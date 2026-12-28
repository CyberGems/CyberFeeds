import type { ArticleQuery } from '../shared/types'

/**
 * Small shape validators for IPC payloads.
 *
 * The renderer is trusted code, but a bug or a compromised renderer must not be
 * able to crash main-process handlers with a wrong type or request an unbounded
 * table scan. Handlers coerce payloads to the shapes the database assumes,
 * following the same pattern as `settings-payload.ts`.
 */

export const MAX_ARTICLE_LIMIT = 20000

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function sanitizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((entry): entry is string => typeof entry === 'string')
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.floor(value)))
}

export function sanitizeArticleQuery(value: unknown): ArticleQuery {
  if (!isRecord(value)) return {}
  const query: ArticleQuery = {}

  if (typeof value.feedId === 'string') query.feedId = value.feedId
  if (value.unreadOnly === true) query.unreadOnly = true
  if (value.readOnly === true) query.readOnly = true
  if (value.starredOnly === true) query.starredOnly = true
  if (value.trashOnly === true) query.trashOnly = true
  if (typeof value.search === 'string') query.search = value.search
  if (value.timeRange === 'today' || value.timeRange === '24h' || value.timeRange === 'week') {
    query.timeRange = value.timeRange
  }
  if (value.hasVideo === true) query.hasVideo = true

  if (Array.isArray(value.priorityKeywords)) {
    query.priorityKeywords = sanitizeStringArray(value.priorityKeywords)
  }
  if (Array.isArray(value.muteKeywords)) {
    query.muteKeywords = sanitizeStringArray(value.muteKeywords)
  }

  if (typeof value.limit === 'number' && Number.isFinite(value.limit)) {
    query.limit = clampInt(value.limit, 0, MAX_ARTICLE_LIMIT)
  }
  if (typeof value.offset === 'number' && Number.isFinite(value.offset)) {
    query.offset = clampInt(value.offset, 0, Number.MAX_SAFE_INTEGER)
  }

  return query
}
