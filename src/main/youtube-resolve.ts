import { FEED_USER_AGENT } from '../shared/user-agent'
import { fetchWithRetry } from './safe-fetch'
import { extractYouTubeVideoId, isYouTubeUrl } from '../shared/youtube'

/**
 * Resolve any YouTube URL (handle @name, channel URL, playlist, custom URL)
 * to its canonical RSS XML feed URL (e.g. https://www.youtube.com/feeds/videos.xml?channel_id=UC...).
 */
export async function resolveYouTubeFeedUrl(rawUrl: string): Promise<string | null> {
  const url = rawUrl.trim()
  if (!isYouTubeUrl(url)) return null

  // If already a feed URL
  if (url.includes('youtube.com/feeds/videos.xml')) {
    return url.startsWith('http') ? url : `https://${url}`
  }

  // Direct channel ID URL: https://www.youtube.com/channel/UCxxxx
  const channelMatch = url.match(/youtube\.com\/channel\/(UC[a-zA-Z0-9_-]+)/i)
  if (channelMatch) {
    return `https://www.youtube.com/feeds/videos.xml?channel_id=${channelMatch[1]}`
  }

  // Playlist URL: https://www.youtube.com/playlist?list=PLxxxx
  const playlistMatch = url.match(/youtube\.com\/playlist\?list=([a-zA-Z0-9_-]+)/i)
  if (playlistMatch) {
    return `https://www.youtube.com/feeds/videos.xml?playlist_id=${playlistMatch[1]}`
  }

  // Video URL: https://www.youtube.com/watch?v=xxx, youtu.be/xxx, /shorts/xxx
  const videoId = extractYouTubeVideoId(url)
  if (videoId) {
    try {
      const oembedUrl = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`
      const resp = await fetchWithRetry(
        oembedUrl,
        {
          headers: {
            'User-Agent': FEED_USER_AGENT,
            Accept: 'application/json'
          }
        },
        { timeoutMs: 5000, retries: 2 }
      )
      if (resp.ok) {
        const data = (await resp.json()) as { author_url?: string }
        if (data?.author_url) {
          const directChannel = data.author_url.match(/youtube\.com\/channel\/(UC[a-zA-Z0-9_-]+)/i)
          if (directChannel) {
            return `https://www.youtube.com/feeds/videos.xml?channel_id=${directChannel[1]}`
          }
          const resolvedChannel = await resolveYouTubeFeedUrl(data.author_url)
          if (resolvedChannel) return resolvedChannel
        }
      }
    } catch (err) {
      console.warn(`[YouTube] Failed to resolve video to channel feed via oEmbed for ${url}:`, err)
    }
  }

  // Format full URL for handle or custom username
  let targetUrl = url
  if (targetUrl.startsWith('@')) {
    targetUrl = `https://www.youtube.com/${targetUrl}`
  } else if (!targetUrl.startsWith('http')) {
    targetUrl = `https://${targetUrl}`
  }

  try {
    const resp = await fetchWithRetry(
      targetUrl,
      {
        headers: {
          'User-Agent': FEED_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        }
      },
      { timeoutMs: 5000, retries: 2 }
    )

    if (!resp.ok) return null
    const text = await resp.text()

    // 1. Check for standard RSS link tag in HTML header
    const rssTagMatch =
      text.match(
        /<link[^>]+href=["'](https:\/\/www\.youtube\.com\/feeds\/videos\.xml\?channel_id=UC[a-zA-Z0-9_-]+)["']/i
      ) || text.match(/<link[^>]+href=["']([^"']*\/feeds\/videos\.xml\?[^"']+)["']/i)
    if (rssTagMatch && rssTagMatch[1]) {
      const href = rssTagMatch[1]
      return href.startsWith('http') ? href : `https://www.youtube.com${href}`
    }

    // 2. Extract channelId / externalId from YouTube JSON / meta tags
    const idMatch =
      text.match(/"channelId":"(UC[a-zA-Z0-9_-]+)"/) ||
      text.match(/"externalId":"(UC[a-zA-Z0-9_-]+)"/) ||
      text.match(/<meta[^>]+itemprop=["']channelId["'][^>]+content=["'](UC[a-zA-Z0-9_-]+)["']/i) ||
      text.match(/<meta[^>]+itemprop=["']identifier["'][^>]+content=["'](UC[a-zA-Z0-9_-]+)["']/i) ||
      text.match(/channel_id=(UC[a-zA-Z0-9_-]+)/)

    if (idMatch && idMatch[1]) {
      return `https://www.youtube.com/feeds/videos.xml?channel_id=${idMatch[1]}`
    }
  } catch (err) {
    console.warn(`[YouTube] Failed to resolve channel feed for ${url}:`, err)
  }

  return null
}
