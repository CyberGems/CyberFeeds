import { XMLParser } from 'fast-xml-parser'
import { hasValidFeedRoot } from '../shared/feed-discovery'
import { hasRedditRemovalMarker, isRemovedRedditListingItem } from '../shared/reddit'
import { redditFeedThumbnail, redditListingThumbnail } from './reddit-thumbnails'

/**
 * Parsing helpers shared by feed preview (`feed-parse.ts`) and the polling
 * worker so both routes apply the same Reddit removal rules, permalink guard
 * and XML root extraction.
 */

export interface ParsedXmlFeed {
  validRoot: boolean
  title: string
  description: string
  link: string
  rawItems: any[]
}

export interface MappedRedditPost {
  title: string
  link: string
  content: string
  snippet: string
  createdAt: number | null
  guid: string
  fullname?: string
  thumbnail?: string
  author?: string
}

export function cleanHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function normalizeRedditLink(link: string): string {
  return (link || '')
    .replace('https://old.reddit.com/', 'https://www.reddit.com/')
    .replace('http://old.reddit.com/', 'https://www.reddit.com/')
}

export function extractXmlLink(linkObj: any): string {
  if (!linkObj) return ''
  if (typeof linkObj === 'string') return linkObj
  if (Array.isArray(linkObj)) {
    const alt = linkObj.find((entry) => entry['@_rel'] === 'alternate') || linkObj[0]
    return extractXmlLink(alt)
  }
  return linkObj['@_href'] || linkObj['#text'] || ''
}

export function parseFeedXml(text: string, fallbackTitle = ''): ParsedXmlFeed {
  const xmlParser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' })
  const parsed = xmlParser.parse(text)
  const validRoot = hasValidFeedRoot(parsed)
  const channel = parsed.rss?.channel || parsed.feed || parsed

  const titleValue = channel.title?.['#text'] ?? channel.title ?? fallbackTitle
  const descriptionValue = channel.description ?? channel.subtitle ?? ''
  const rawItems = Array.isArray(channel.item)
    ? channel.item
    : Array.isArray(channel.entry)
      ? channel.entry
      : channel.item
        ? [channel.item]
        : channel.entry
          ? [channel.entry]
          : []

  return {
    validRoot,
    title: typeof titleValue === 'string' ? titleValue : String(titleValue ?? ''),
    description: typeof descriptionValue === 'string' ? descriptionValue : String(descriptionValue),
    link: extractXmlLink(channel.link),
    rawItems
  }
}

export function mapRedditListing(data: any): MappedRedditPost[] {
  const posts = data?.data?.children || []
  return posts
    .filter((post: any) => post?.data && !isRemovedRedditListingItem(post.data))
    .map((post: any) => {
      const d = post.data || {}
      // Guard the permalink: an item without one used to produce
      // https://www.reddit.comundefined through template interpolation.
      const link = d.permalink ? `https://www.reddit.com${d.permalink}` : d.url || ''
      const content =
        d.selftext_html || d.selftext || (d.url ? `<a href="${d.url}">${d.url}</a>` : '')
      const snippet = cleanHtml(String(content)).slice(0, 300)
      const createdAt =
        typeof d.created === 'number' && Number.isFinite(d.created) ? d.created * 1000 : null
      return {
        title: d.title?.trim() || '(No title)',
        link,
        content,
        snippet,
        createdAt,
        guid: d.permalink || d.id || link,
        fullname: typeof d.name === 'string' ? d.name : undefined,
        thumbnail: redditListingThumbnail(d),
        author: d.author || undefined
      }
    })
}

/**
 * Applies Reddit's removal filter and old.reddit link normalization to RSS
 * items, attaching the resolved thumbnail. Used by both the preview parser and
 * the polling worker.
 */
export function sanitizeRedditRssItems<T extends Record<string, any>>(items: T[]): T[] {
  return items
    .filter((item) => {
      const body = item.contentSnippet || cleanHtml(item['content:encoded'] || item.content || '')
      return !hasRedditRemovalMarker(item.title, body)
    })
    .map((item) => ({
      ...item,
      thumbnail: redditFeedThumbnail(item),
      link: normalizeRedditLink(item.link || '')
    }))
}
