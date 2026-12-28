/** Shared Reddit feed URL helpers — used by main IPC and feed-fetcher worker. */

import { DEFAULT_LANGUAGE, normalizeLanguage } from './languages'
import { getTranslations } from './translations'

export { FEED_USER_AGENT } from './user-agent'

export type RedditTarget = {
  kind: 'subreddit' | 'user'
  name: string
  /** Optional listing sort segment (hot/new/top/rising). */
  sort?: string
}

function ensureUrl(raw: string): URL | null {
  try {
    let trimmed = raw.trim()
    if (/^\/?(r|u|user)\//i.test(trimmed)) {
      trimmed = trimmed.replace(/^\/+/, '')
      return new URL(`https://www.reddit.com/${trimmed}`)
    }
    return new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`)
  } catch {
    return null
  }
}

export function isRedditSourceUrl(raw: string | null | undefined): boolean {
  const url = raw ? ensureUrl(raw) : null
  return (
    !!url &&
    (url.protocol === 'https:' || url.protocol === 'http:') &&
    (/(^|\.)reddit\.com$/i.test(url.hostname) || url.hostname === 'redd.it')
  )
}

const REDDIT_REMOVAL_MARKER =
  /^\[\s*(?:deleted|removed(?: by (?:(?:a )?moderators?|reddit(?: on account of violating the content policy\.?)?))?)\s*\]/i
const REDDIT_FEED_FOOTER = /^(?:submitted by\s+\/?u\/[\w-]+\s*)?(?:\[link\]\s*)?(?:\[comments\])?$/i

export function hasRedditRemovalMarker(
  title: string | null | undefined,
  body: string | null | undefined
): boolean {
  const heading = title?.trim() ?? ''
  if (heading.match(REDDIT_REMOVAL_MARKER)?.[0] === heading) return true

  const text = body?.trim() ?? ''
  const marker = text.match(REDDIT_REMOVAL_MARKER)?.[0]
  return !!marker && REDDIT_FEED_FOOTER.test(text.slice(marker.length).trim())
}

export function isRemovedRedditListingItem(item: {
  title?: string
  selftext?: string
  removed?: boolean
  removed_by_category?: string | null
}): boolean {
  const category = item.removed_by_category
  return (
    item.removed === true ||
    (typeof category === 'string' && category.trim() !== '') ||
    hasRedditRemovalMarker(item.title, item.selftext)
  )
}

/**
 * Detect Reddit feed-ish URLs:
 * /r/sub, /r/sub/, /r/sub/.rss, /r/sub.rss, /r/sub/hot/.rss, .json, users, etc.
 */
export function parseRedditFeedUrl(raw: string): RedditTarget | null {
  const u = ensureUrl(raw)
  if (!u) return null
  if (!/(^|\.)reddit\.com$/i.test(u.hostname)) return null

  const path = u.pathname

  // /r/Name[/sort][/.rss|/rss|.rss|.json]/
  const sub = path.match(/^\/r\/([^/]+)(?:\/(hot|new|top|rising))?\/?(?:\.rss|rss|\.json)?\/?$/i)
  if (sub?.[1]) {
    return { kind: 'subreddit', name: sub[1], sort: sub[2]?.toLowerCase() }
  }

  // Legacy /r/Name.rss (no slash before .rss) — broken form some clients produce
  const legacySub = path.match(/^\/r\/([^/.]+)\.rss\/?$/i)
  if (legacySub?.[1]) {
    return { kind: 'subreddit', name: legacySub[1] }
  }

  // /user/Name[/submitted|/comments][/.rss|...] or /u/Name[...]
  const user = path.match(
    /^\/(?:user|u)\/([^/]+)(?:\/(?:submitted|comments))?\/?(?:\.rss|rss|\.json)?\/?$/i
  )
  if (user?.[1]) {
    return { kind: 'user', name: user[1] }
  }

  return null
}

export function isRedditFeedUrl(raw: string): boolean {
  return !!parseRedditFeedUrl(raw)
}

export function redditCanonicalRssUrl(target: RedditTarget): string {
  if (target.kind === 'user') {
    return `https://www.reddit.com/user/${target.name}/.rss`
  }
  const sort = target.sort ? `/${target.sort}` : ''
  return `https://www.reddit.com/r/${target.name}${sort}/.rss`
}

export function redditJsonApiUrl(target: RedditTarget): string {
  if (target.kind === 'user') {
    return `https://www.reddit.com/user/${target.name}/.json?limit=100`
  }
  const sort = target.sort ? `/${target.sort}` : ''
  return `https://www.reddit.com/r/${target.name}${sort}/.json?limit=100`
}

/** RSS URL variants to try (standard www.reddit.com RSS endpoint). */
export function redditRssFallbackUrls(target: RedditTarget): string[] {
  if (target.kind === 'user') {
    return [`https://www.reddit.com/user/${target.name}/.rss`]
  }
  const sort = target.sort ? `/${target.sort}` : ''
  const urls = [`https://www.reddit.com/r/${target.name}${sort}/.rss`]
  if (sort) {
    urls.push(`https://www.reddit.com/r/${target.name}/.rss`)
  }
  return [...new Set(urls)]
}

/** Normalize a Reddit URL for storage; leave non-Reddit URLs unchanged. */
export function normalizeFeedUrl(raw: string): string {
  const trimmed = raw.trim()
  const target = parseRedditFeedUrl(trimmed)
  if (target) return redditCanonicalRssUrl(target)
  return trimmed.startsWith('http') ? trimmed : `https://${trimmed}`
}

export function formatHttpFeedError(
  status: number,
  lang = DEFAULT_LANGUAGE,
  context = 'Feed'
): string {
  const errors = getTranslations(normalizeLanguage(lang)).feedErrors
  const isReddit = context.toLowerCase().includes('reddit')
  const isYouTube = context.toLowerCase().includes('youtube')
  const fill = (template: string): string => template.replace('{context}', context)

  if (status === 429) {
    if (isReddit) return fill(errors.http429Reddit)
    if (isYouTube) return fill(errors.http429YouTube)
    return fill(errors.http429Generic)
  }

  if (status === 403) {
    if (isReddit) return fill(errors.http403Reddit)
    if (isYouTube) return fill(errors.http403YouTube)
    return fill(errors.http403Generic)
  }

  if (status === 404) {
    if (isReddit) return fill(errors.http404Reddit)
    if (isYouTube) return fill(errors.http404YouTube)
    return fill(errors.http404Generic)
  }

  if (status === 500 || status === 502 || status === 503) {
    if (isYouTube) {
      return errors.http5xxYouTube.replace('{context}', context).replace('{status}', String(status))
    }
    return errors.http5xxGeneric.replace('{context}', context).replace('{status}', String(status))
  }

  return `${context}: HTTP ${status}`
}
