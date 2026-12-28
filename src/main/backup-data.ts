import type { Article, Feed, Folder } from '../shared/types'

/**
 * Normalized contents of a backup file that passed validation.
 *
 * Restoring a backup wipes the current library first, so the payload must be
 * checked before anything is deleted: an arbitrary JSON file (or a truncated
 * one) would otherwise leave the user with an empty app.
 */
export interface ValidatedBackup {
  version: number
  settings?: Record<string, unknown>
  folders: Folder[]
  feeds: Feed[]
  starredArticles: Article[]
}

export type BackupValidationResult =
  { ok: true; data: ValidatedBackup } | { ok: false; error: string }

const KNOWN_VERSIONS = new Set([1, 2])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function optionalNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password
  } catch {
    return false
  }
}

function fail(error: string): BackupValidationResult {
  return { ok: false, error }
}

export function validateBackupData(raw: unknown): BackupValidationResult {
  if (!isRecord(raw)) return fail('Not a CyberFeeds backup')

  // Older backups may have no version at all; treat them as legacy version 1.
  const version = raw.version ?? 1
  if (typeof version !== 'number' || !KNOWN_VERSIONS.has(version)) {
    return fail(`Unsupported backup version: ${String(raw.version)}`)
  }

  if (!Array.isArray(raw.feeds)) return fail('Backup has no feeds list')
  if (raw.folders != null && !Array.isArray(raw.folders)) return fail('Invalid folders list')
  if (raw.starredArticles != null && !Array.isArray(raw.starredArticles)) {
    return fail('Invalid starred articles list')
  }
  if (raw.settings != null && !isRecord(raw.settings)) return fail('Invalid settings object')

  const folders: Folder[] = []
  for (const [index, entry] of (raw.folders ?? []).entries()) {
    if (!isRecord(entry) || typeof entry.id !== 'string' || typeof entry.name !== 'string') {
      return fail(`Invalid folder at index ${index}`)
    }
    folders.push({
      id: entry.id,
      name: entry.name,
      sortOrder: numberOr(entry.sortOrder, index)
    })
  }

  const folderIds = new Set(folders.map((folder) => folder.id))

  const feeds: Feed[] = []
  for (const [index, entry] of raw.feeds.entries()) {
    if (
      !isRecord(entry) ||
      typeof entry.id !== 'string' ||
      typeof entry.title !== 'string' ||
      typeof entry.url !== 'string'
    ) {
      return fail(`Invalid feed at index ${index}`)
    }
    if (!isHttpUrl(entry.url)) return fail(`Invalid feed URL at index ${index}`)
    if (entry.link != null && (typeof entry.link !== 'string' || !isHttpUrl(entry.link))) {
      return fail(`Invalid feed link at index ${index}`)
    }
    const folderId = text(entry.folderId)
    if (folderId !== '' && !folderIds.has(folderId)) {
      return fail(`Feed at index ${index} references a missing folder`)
    }
    feeds.push({
      id: entry.id,
      title: entry.title,
      url: entry.url,
      link: optionalText(entry.link) ?? undefined,
      folderId,
      icon: optionalText(entry.icon) ?? undefined,
      lastFetched: optionalNumber(entry.lastFetched) ?? undefined,
      errorCount: numberOr(entry.errorCount, 0),
      disabled: Boolean(entry.disabled)
    })
  }

  const feedIds = new Set(feeds.map((feed) => feed.id))
  const starredArticles: Article[] = []
  for (const [index, entry] of (raw.starredArticles ?? []).entries()) {
    if (
      !isRecord(entry) ||
      typeof entry.id !== 'string' ||
      typeof entry.feedId !== 'string' ||
      typeof entry.guid !== 'string'
    ) {
      return fail(`Invalid starred article at index ${index}`)
    }
    if (!feedIds.has(entry.feedId)) {
      return fail(`Starred article at index ${index} references a missing feed`)
    }
    if (typeof entry.link === 'string' && entry.link !== '' && !isHttpUrl(entry.link)) {
      return fail(`Invalid starred article link at index ${index}`)
    }
    const starred = entry.starred === 0 ? 0 : 1
    const pinnedAt = starred === 1 ? optionalNumber(entry.pinnedAt) : null
    starredArticles.push({
      id: entry.id,
      feedId: entry.feedId,
      title: text(entry.title),
      link: text(entry.link),
      pubDate: numberOr(entry.pubDate, 0),
      content: text(entry.content),
      snippet: text(entry.snippet),
      author: optionalText(entry.author) ?? undefined,
      thumbnail: optionalText(entry.thumbnail) ?? undefined,
      read: entry.read ? 1 : 0,
      starred,
      pinnedAt,
      guid: entry.guid
    })
  }

  return {
    ok: true,
    data: {
      version,
      settings: raw.settings as Record<string, unknown> | undefined,
      folders,
      feeds,
      starredArticles
    }
  }
}
