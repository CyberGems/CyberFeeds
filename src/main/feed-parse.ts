import RssParser from 'rss-parser'
import * as db from './db'
import { resolveLanguage } from '../shared/languages'
import { getTranslations } from '../shared/translations'
import { discoverFeedUrlFromHtml, isHtmlDocument } from '../shared/feed-discovery'
import {
  FEED_USER_AGENT,
  formatHttpFeedError,
  parseRedditFeedUrl,
  redditCanonicalRssUrl,
  redditJsonApiUrl,
  redditRssFallbackUrls
} from '../shared/reddit'
import {
  isYouTubeUrl,
  getYouTubeCanonicalGuid,
  extractYouTubeVideoId,
  extractYouTubeDescription,
  extractYouTubeViews,
  buildYouTubeArticleContent
} from '../shared/youtube'
import { fetchWithRetry } from './safe-fetch'
import { resolveYouTubeFeedUrl } from './youtube-resolve'
import {
  extractXmlLink,
  mapRedditListing,
  normalizeRedditLink,
  parseFeedXml,
  sanitizeRedditRssItems
} from './feed-parse-shared'

const rssParser = new RssParser({
  timeout: 5500,
  headers: {
    'User-Agent': FEED_USER_AGENT,
    Accept: 'application/rss+xml, application/xml, text/xml, */*'
  },
  customFields: {
    item: [
      ['media:group', 'mediaGroup'],
      ['media:description', 'mediaDescription'],
      ['media:community', 'mediaCommunity'],
      ['media:thumbnail', 'redditThumbnails', { keepArray: true }],
      ['yt:videoId', 'ytVideoId'],
      ['yt:channelId', 'ytChannelId']
    ]
  }
})

function uiLang(): string {
  return resolveLanguage(db.getSettings().language)
}

async function parseRedditFeed(url: string): Promise<any> {
  const target = parseRedditFeedUrl(url)
  if (!target) throw new Error('Not a Reddit feed URL')

  const lang = uiLang()
  const title = target.kind === 'subreddit' ? `r/${target.name}` : `u/${target.name}`
  const link = redditCanonicalRssUrl(target).replace(/\/\.rss$/, '/')
  let rateLimited = false
  const errors: string[] = []

  // Prefer Atom/RSS first — Reddit's public JSON endpoint often returns 403 to desktop UAs.
  for (const rssUrl of redditRssFallbackUrls(target)) {
    try {
      const resp = await fetchWithRetry(rssUrl, {
        headers: {
          'User-Agent': FEED_USER_AGENT,
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*'
        }
      })
      if (!resp.ok) {
        if (resp.status === 429 || resp.status === 503) rateLimited = true
        errors.push(`${rssUrl} → HTTP ${resp.status}`)
        continue
      }
      const text = await resp.text()
      if (!text || text.trim().toLowerCase().startsWith('<!doctype html')) {
        errors.push(`${rssUrl} → HTML/empty`)
        continue
      }
      const feed = await rssParser.parseString(text)
      const sanitizedItems = sanitizeRedditRssItems(feed?.items || [])
      if (sanitizedItems.length > 0) {
        return {
          title: feed.title || title,
          description: feed.description || '',
          link: normalizeRedditLink(feed.link || link),
          items: sanitizedItems,
          resolvedUrl: redditCanonicalRssUrl(target)
        }
      }
      errors.push(`${rssUrl} → no items`)
    } catch (err) {
      errors.push(`${rssUrl} → ${err instanceof Error ? err.message : String(err)}`)
      console.warn(`[Reddit] RSS fallback failed for ${rssUrl}:`, err)
    }
  }

  // JSON API second (better thumbnails when available)
  const jsonUrl = redditJsonApiUrl(target)
  try {
    const resp = await fetchWithRetry(jsonUrl, {
      headers: { 'User-Agent': FEED_USER_AGENT, Accept: 'application/json' }
    })
    if (resp.ok) {
      const data = await resp.json()
      const mapped = mapRedditListing(data)
      if (mapped.length > 0) {
        return {
          title,
          description: '',
          link,
          items: mapped.map((post) => ({
            title: post.title,
            link: post.link,
            content: post.content,
            contentSnippet: post.snippet,
            pubDate: post.createdAt ? new Date(post.createdAt).toISOString() : '',
            isoDate: post.createdAt ? new Date(post.createdAt).toISOString() : '',
            guid: post.guid,
            thumbnail: post.thumbnail,
            creator: post.author
          })),
          resolvedUrl: redditCanonicalRssUrl(target)
        }
      }
      errors.push(`${jsonUrl} → no items`)
    } else {
      if (resp.status === 429 || resp.status === 503) rateLimited = true
      errors.push(`${jsonUrl} → HTTP ${resp.status}`)
    }
  } catch (err) {
    errors.push(`${jsonUrl} → ${err instanceof Error ? err.message : String(err)}`)
    console.warn(`[Reddit] JSON fetch failed for ${jsonUrl}:`, err)
  }

  console.warn('[Reddit] All strategies failed:', errors.join(' | '))

  if (rateLimited) {
    throw new Error(formatHttpFeedError(429, lang, 'Reddit'))
  }

  throw new Error(getTranslations(lang).feedErrors.redditFetchFailed)
}

export async function robustParse(url: string): Promise<any> {
  if (parseRedditFeedUrl(url)) {
    return parseRedditFeed(url)
  }

  let targetUrl = url
  if (isYouTubeUrl(url) && !url.includes('youtube.com/feeds/videos.xml')) {
    const resolved = await resolveYouTubeFeedUrl(url)
    if (resolved) targetUrl = resolved
  }

  const headers = {
    'User-Agent': FEED_USER_AGENT,
    Accept: 'application/rss+xml, application/xml, text/xml, text/html, */*'
  }

  try {
    const resp = await fetchWithRetry(targetUrl, { headers })
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
    const feed = await rssParser.parseString(await resp.text())
    if (feed?.items) {
      feed.items = feed.items.map((item: any) => {
        const ytGuid = getYouTubeCanonicalGuid(item)
        if (ytGuid) {
          item.guid = ytGuid
          const videoId = extractYouTubeVideoId(ytGuid) || extractYouTubeVideoId(item.link || '')
          const ytDesc = extractYouTubeDescription(item)
          const views = extractYouTubeViews(item)
          if (videoId) {
            item.link = `https://www.youtube.com/watch?v=${videoId}`
            item.content = buildYouTubeArticleContent({
              videoId,
              title: item.title?.trim() || '(No title)',
              description: ytDesc,
              views,
              author:
                typeof item.author === 'object' ? item.author?.name : item.creator || item.author,
              lang: uiLang()
            })
            item.contentSnippet = ytDesc || item.contentSnippet
          }
        }
        return item
      })
    }
    return { ...feed, resolvedUrl: targetUrl }
  } catch (err) {
    console.error(`Standard RSS parsing failed for ${targetUrl}, trying robust fallback...`, err)

    const resp = await fetchWithRetry(targetUrl, { headers })
    if (!resp.ok) {
      const feedContext = isYouTubeUrl(targetUrl) || isYouTubeUrl(url) ? 'YouTube' : 'Feed'
      throw new Error(formatHttpFeedError(resp.status, uiLang(), feedContext))
    }
    let text = await resp.text()

    if (isHtmlDocument(text)) {
      console.log(`[Discovery] HTML detected at ${targetUrl}, searching for RSS links...`)
      const discoveredUrl = discoverFeedUrlFromHtml(text, targetUrl)

      if (discoveredUrl) {
        console.log(`[Discovery] Found RSS link: ${discoveredUrl}, fetching...`)
        const subResp = await fetchWithRetry(discoveredUrl, { headers })
        if (subResp.ok) {
          targetUrl = discoveredUrl
          text = await subResp.text()
        }
      } else {
        const lowerUrl = targetUrl.toLowerCase()
        if (lowerUrl.endsWith('/rss') || lowerUrl.endsWith('/rss/')) {
          const guessUrl = lowerUrl.endsWith('/') ? `${targetUrl}feed` : `${targetUrl}/feed`
          console.log(`[Discovery] Guessing feed URL: ${guessUrl}`)
          const guessResp = await fetchWithRetry(guessUrl, { headers })
          if (guessResp.ok) {
            targetUrl = guessUrl
            text = await guessResp.text()
          }
        }
      }
    }

    const parsedFeed = parseFeedXml(text, targetUrl)
    const channelTitle = parsedFeed.title || targetUrl
    const channelDesc = parsedFeed.description
    const channelLink = parsedFeed.link
    const isYtFeed = isYouTubeUrl(targetUrl) || isYouTubeUrl(channelLink)

    const items = parsedFeed.rawItems.map((item: any) => {
      const title = item.title?.['#text'] || item.title || 'Untitled'
      const link = extractXmlLink(item.link)
      const ytGuid = getYouTubeCanonicalGuid(item)
      const isYt = Boolean(ytGuid || isYtFeed || isYouTubeUrl(link))
      const ytDesc = isYt ? extractYouTubeDescription(item) : ''
      const videoId = (ytGuid ? extractYouTubeVideoId(ytGuid) : null) || extractYouTubeVideoId(link)

      let content =
        item['content:encoded'] || item.content?.['#text'] || item.content || item.description || ''
      if (isYt && videoId) {
        content = buildYouTubeArticleContent({
          videoId,
          title: String(title).trim(),
          description: ytDesc,
          views: extractYouTubeViews(item),
          lang: uiLang()
        })
      }

      const pubDate = item.pubDate || item.published || item.updated || ''
      const guid = ytGuid || item.guid?.['#text'] || item.guid || item.id || link

      return {
        title,
        link: videoId ? `https://www.youtube.com/watch?v=${videoId}` : link,
        content,
        contentSnippet: ytDesc || undefined,
        pubDate,
        guid,
        isoDate: pubDate
      }
    })

    if (items.length === 0) {
      if (isHtmlDocument(text)) {
        throw new Error(getTranslations(uiLang()).feedErrors.notAFeedUrl)
      }
      throw err
    }

    return {
      title: channelTitle,
      description: channelDesc,
      link: channelLink,
      items,
      resolvedUrl: targetUrl
    }
  }
}
