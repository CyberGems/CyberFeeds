import Database from 'better-sqlite3'
import { app } from 'electron'
import type {
  Folder,
  Feed,
  Article,
  AppSettings,
  BackupData,
  NotificationHistoryItem,
  WindowState,
  CleanupScope
} from './types'
import { DEFAULT_SETTINGS } from './types'
import { hasRedditRemovalMarker, isRedditSourceUrl } from '../shared/reddit'
import { normalizeSearchText } from '../shared/search-text'
import { normalizeColorIntensity, normalizeTintId } from '../shared/tints'
import { normalizeNotificationScale, normalizeNotificationWidth } from '../shared/notification-size'
import { articleHasVideo } from '../shared/youtube'
import { normalizeShortcuts } from '../shared/shortcuts'
import { resolveDbPath } from './db-file'
import {
  addColumnIfMissing,
  dedupeNotificationHistory,
  migrateArticlesDedupe,
  migrateArticlesHasVideo,
  migrateArticlesUniquePerFeed,
  migratePollUnfocusedSetting,
  seedSetting
} from './db-migrations'
import { normalizeFeedUpdate } from './feed-update'
import { validateBackupData } from './backup-data'
import { sanitizeRestoredSettings } from './settings-payload'
import { ARTICLE_COUNTS_SQL } from './article-counts'

let db: Database.Database

export const TRASH_RETENTION_DAYS = 30

export function initDb(): void {
  const dbPath = resolveDbPath(app.getPath('userData'))
  db = new Database(dbPath)
  db.function('search_text', { deterministic: true }, normalizeSearchText)
  db.pragma('journal_mode = WAL')
  db.pragma('synchronous = NORMAL')
  db.pragma('cache_size = -32000') // 32MB cache
  db.pragma('foreign_keys = ON')
  createSchema()
  migrate()
  createVisibilityViews()
  purgeOldTrash(TRASH_RETENTION_DAYS)
}

function createVisibilityViews(): void {
  db.function(
    'reddit_removal_marker',
    { deterministic: true },
    (title: string | null, body: string | null) => Number(hasRedditRemovalMarker(title, body))
  )
  db.function('reddit_source', { deterministic: true }, (url: string | null) =>
    Number(isRedditSourceUrl(url))
  )

  // Hide placeholders stored by older versions while retaining the underlying rows.
  // Check feed provenance only when the article or notification has a removal marker.
  db.exec(`
    CREATE TEMP VIEW visible_articles AS
    SELECT a.* FROM articles a
    WHERE CASE WHEN reddit_removal_marker(a.title, a.snippet)
      THEN NOT (reddit_source(a.link) OR reddit_source((SELECT f.url FROM feeds f WHERE f.id = a.feedId)))
      ELSE 1 END;

    CREATE TEMP VIEW visible_notification_history AS
    SELECT nh.* FROM notification_history nh
    WHERE CASE WHEN reddit_removal_marker(nh.title, nh.body)
      THEN NOT (reddit_source(nh.link) OR reddit_source((
        SELECT f.url FROM articles a JOIN feeds f ON f.id = a.feedId WHERE a.id = nh.articleId
      )))
      ELSE 1 END;
  `)
}

function migrate(): void {
  // Each step is isolated: a failure is logged with the step name instead of
  // being swallowed, and the remaining migrations still run.
  const steps: [string, () => unknown][] = [
    ['articles.thumbnail', () => addColumnIfMissing(db, 'articles', 'thumbnail', 'TEXT')],
    ['articles.deletedAt', () => addColumnIfMissing(db, 'articles', 'deletedAt', 'INTEGER')],
    [
      'notification_history.thumbnail',
      () => addColumnIfMissing(db, 'notification_history', 'thumbnail', 'TEXT')
    ],
    [
      'notification_history.receivedAt',
      () => addColumnIfMissing(db, 'notification_history', 'receivedAt', 'INTEGER')
    ],
    [
      'feeds.disabled',
      () => addColumnIfMissing(db, 'feeds', 'disabled', 'INTEGER NOT NULL DEFAULT 0')
    ],
    [
      'idx_articles_deleted',
      () => db.exec('CREATE INDEX IF NOT EXISTS idx_articles_deleted ON articles(deletedAt)')
    ],
    ['dedupe articles', () => migrateArticlesDedupe(db)],
    ['dedupe notification history', () => dedupeNotificationHistory(db)],
    [
      'seed shortcuts',
      () => seedSetting(db, 'shortcuts', JSON.stringify(DEFAULT_SETTINGS.shortcuts))
    ],
    ['mig_poll_unfocused_v2', () => migratePollUnfocusedSetting(db)],
    [
      'articles.hasVideo',
      () => addColumnIfMissing(db, 'articles', 'hasVideo', 'INTEGER NOT NULL DEFAULT 0')
    ],
    [
      'idx_articles_has_video',
      () =>
        db.exec(
          'CREATE INDEX IF NOT EXISTS idx_articles_has_video ON articles(hasVideo, pubDate DESC)'
        )
    ],
    ['mig_articles_has_video_v1', () => migrateArticlesHasVideo(db, buildVideoClause())],
    ['articles.pinnedAt', () => addColumnIfMissing(db, 'articles', 'pinnedAt', 'INTEGER')],
    ['articles UNIQUE(feedId, guid)', () => migrateArticlesUniquePerFeed(db)],
    [
      'idx_articles_timeline',
      () =>
        db.exec(
          'CREATE INDEX IF NOT EXISTS idx_articles_timeline ON articles(deletedAt, pubDate DESC, id DESC)'
        )
    ],
    [
      'idx_articles_starred_pinned',
      () =>
        db.exec(
          'CREATE INDEX IF NOT EXISTS idx_articles_starred_pinned ON articles(starred, pinnedAt DESC, pubDate DESC)'
        )
    ]
  ]

  for (const [name, step] of steps) {
    try {
      step()
    } catch (err) {
      console.warn(`[DB] Migration step "${name}" failed:`, err)
    }
  }
}

function createSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS folders (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sortOrder INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS feeds (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      url TEXT NOT NULL UNIQUE,
      link TEXT,
      folderId TEXT NOT NULL DEFAULT '',
      icon TEXT,
      lastFetched INTEGER,
      errorCount INTEGER NOT NULL DEFAULT 0,
      disabled INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS articles (
      id TEXT PRIMARY KEY,
      feedId TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      link TEXT NOT NULL DEFAULT '',
      pubDate INTEGER NOT NULL DEFAULT 0,
      content TEXT NOT NULL DEFAULT '',
      snippet TEXT NOT NULL DEFAULT '',
      author TEXT,
      thumbnail TEXT,
      read INTEGER NOT NULL DEFAULT 0,
      starred INTEGER NOT NULL DEFAULT 0,
      pinnedAt INTEGER,
      deletedAt INTEGER,
      guid TEXT NOT NULL,
      hasVideo INTEGER NOT NULL DEFAULT 0,
      UNIQUE(feedId, guid),
      FOREIGN KEY (feedId) REFERENCES feeds(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notification_history (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      link TEXT NOT NULL,
      feedName TEXT NOT NULL,
      icon TEXT,
      thumbnail TEXT,
      articleId TEXT,
      createdAt INTEGER NOT NULL,
      receivedAt INTEGER
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notified_articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      articleId TEXT,
      link TEXT,
      notifiedAt INTEGER NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_notified_aid ON notified_articles(articleId) WHERE articleId IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_notified_link ON notified_articles(link) WHERE link IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_notified_time ON notified_articles(notifiedAt);

    CREATE TABLE IF NOT EXISTS window_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      x INTEGER,
      y INTEGER,
      width INTEGER NOT NULL DEFAULT 1280,
      height INTEGER NOT NULL DEFAULT 800,
      maximized INTEGER NOT NULL DEFAULT 1
    );

    CREATE INDEX IF NOT EXISTS idx_articles_feed ON articles(feedId);
    CREATE INDEX IF NOT EXISTS idx_articles_date ON articles(pubDate DESC);
    CREATE INDEX IF NOT EXISTS idx_articles_unread ON articles(read, pubDate DESC);
    CREATE INDEX IF NOT EXISTS idx_articles_starred ON articles(starred, pubDate DESC);
    CREATE INDEX IF NOT EXISTS idx_articles_guid ON articles(guid);

    INSERT OR IGNORE INTO window_state (id, width, height, maximized) VALUES (1, 1280, 800, 0);
  `)

  try {
    db.exec(`
      INSERT OR IGNORE INTO notified_articles (articleId, link, notifiedAt)
      SELECT articleId, link, COALESCE(receivedAt, createdAt)
      FROM notification_history
      WHERE articleId IS NOT NULL OR link IS NOT NULL;
    `)
  } catch {
    /* ignore */
  }

  // Mixed-DPI restore: remember which monitor the window was on
  try {
    db.exec('ALTER TABLE window_state ADD COLUMN displayId INTEGER')
  } catch {
    /* already exists */
  }
  try {
    db.exec('ALTER TABLE window_state ADD COLUMN displayBounds TEXT')
  } catch {
    /* already exists */
  }

  // Seed default settings if empty
  const count = (db.prepare('SELECT COUNT(*) as c FROM settings').get() as { c: number }).c
  if (count === 0) {
    const settingsStr = JSON.stringify(DEFAULT_SETTINGS)
    db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('app', settingsStr)
  }
}

// ─── Folders ───────────────────────────────────────────────────────────────

export function getFolders(): Folder[] {
  return db.prepare('SELECT * FROM folders ORDER BY sortOrder ASC').all() as Folder[]
}

export function addFolder(folder: Folder): void {
  db.prepare('INSERT INTO folders (id, name, sortOrder) VALUES (?, ?, ?)').run(
    folder.id,
    folder.name,
    folder.sortOrder
  )
}

export function updateFolder(id: string, name: string): void {
  db.prepare('UPDATE folders SET name = ? WHERE id = ?').run(name, id)
}

export function deleteFolder(id: string): void {
  db.transaction(() => {
    db.prepare("UPDATE feeds SET folderId = '' WHERE folderId = ?").run(id)
    db.prepare('DELETE FROM folders WHERE id = ?').run(id)
  })()
}

export function reorderFolders(ids: string[]): void {
  if (!Array.isArray(ids)) return
  const safeIds = ids.filter((id): id is string => typeof id === 'string')
  const stmt = db.prepare('UPDATE folders SET sortOrder = ? WHERE id = ?')
  db.transaction(() => {
    safeIds.forEach((id, i) => stmt.run(i, id))
  })()
}

// ─── Feeds ─────────────────────────────────────────────────────────────────

export function getFeeds(): Feed[] {
  return (db.prepare('SELECT * FROM feeds').all() as Record<string, unknown>[]).map((f) => ({
    ...f,
    disabled: f.disabled === 1
  })) as Feed[]
}

export function addFeed(feed: Feed): void {
  db.prepare(
    `
    INSERT INTO feeds (id, title, url, link, folderId, icon, lastFetched, errorCount, disabled)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  ).run(
    feed.id,
    feed.title,
    feed.url,
    feed.link ?? null,
    feed.folderId,
    feed.icon ?? null,
    feed.lastFetched ?? null,
    feed.errorCount,
    feed.disabled ? 1 : 0
  )
}

export function addFeeds(feeds: Feed[]): void {
  if (feeds.length === 0) return

  const stmt = db.prepare(`
    INSERT OR IGNORE INTO feeds (id, title, url, link, folderId, icon, lastFetched, errorCount, disabled)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  db.transaction(() => {
    for (const feed of feeds) {
      stmt.run(
        feed.id,
        feed.title,
        feed.url,
        feed.link ?? null,
        feed.folderId,
        feed.icon ?? null,
        feed.lastFetched ?? null,
        feed.errorCount,
        feed.disabled ? 1 : 0
      )
    }
  })()
}

export function updateFeed(feed: Partial<Feed> & { id: string }): void {
  const { columns, values, rejected } = normalizeFeedUpdate(feed as Record<string, unknown>)
  if (rejected.length > 0) {
    console.warn(`[db] updateFeed ignored unsupported column(s): ${rejected.join(', ')}`)
  }
  if (columns.length === 0) return

  const sets = columns.map((column) => `${column} = ?`)
  db.prepare(`UPDATE feeds SET ${sets.join(', ')} WHERE id = ?`).run(...values, feed.id)
}

export function deleteFeed(id: string): void {
  db.transaction(() => {
    db.prepare('DELETE FROM articles WHERE feedId = ?').run(id)
    db.prepare('DELETE FROM feeds WHERE id = ?').run(id)
  })()
}

/** Delete every feed and its articles while keeping the user's folders intact. */
export function deleteAllFeeds(): number {
  const count = (db.prepare('SELECT COUNT(*) as c FROM feeds').get() as { c: number }).c
  db.transaction(() => {
    db.prepare('DELETE FROM articles').run()
    db.prepare('DELETE FROM feeds').run()
  })()
  return count
}

export function getFeedById(id: string): Feed | undefined {
  return db.prepare('SELECT * FROM feeds WHERE id = ?').get(id) as Feed | undefined
}

/**
 * For every feed with no icon, derive a Google S2 favicon URL from the feed's
 * link/url and persist it. Called once on startup — SQLite only, no HTTP.
 * The browser will resolve the actual favicon images lazily.
 */
export function backfillFavicons(): void {
  const feeds = db
    .prepare('SELECT id, url, link FROM feeds WHERE icon IS NULL OR icon = ?')
    .all('') as Feed[]
  if (feeds.length === 0) return

  const stmt = db.prepare('UPDATE feeds SET icon = ? WHERE id = ?')
  const update = db.transaction(() => {
    for (const feed of feeds) {
      try {
        const base = feed.link || feed.url
        const domain = new URL(base).hostname
        const icon = `https://www.google.com/s2/favicons?domain=${domain}&sz=32`
        stmt.run(icon, feed.id)
      } catch {
        /* skip invalid URLs */
      }
    }
  })
  update()
  console.log(`[DB] Backfilled favicons for ${feeds.length} feeds`)
}

// ─── Articles ──────────────────────────────────────────────────────────────

export interface ArticleQuery {
  feedId?: string
  unreadOnly?: boolean
  readOnly?: boolean
  starredOnly?: boolean
  trashOnly?: boolean
  search?: string
  timeRange?: string
  hasVideo?: boolean
  priorityKeywords?: string[]
  muteKeywords?: string[]
  limit?: number
  offset?: number
}

const VIDEO_LINK_PATTERNS = [
  '%youtube.com/watch%',
  '%youtube.com/shorts%',
  '%youtube.com/live%',
  '%youtu.be/%',
  '%rumble.com/%',
  '%vimeo.com/%',
  '%dailymotion.com/video/%',
  '%bitchute.com/video/%',
  '%streamable.com/%',
  '%odysee.com/@%',
  '%tiktok.com/@%/video/%',
  '%twitch.tv/videos/%',
  '%clips.twitch.tv%'
]

const VIDEO_CONTENT_PATTERNS = [
  '%<video%',
  '%youtube.com/embed%',
  '%youtube-nocookie.com/embed%',
  '%wp-block-embed-youtube%',
  '%player.vimeo.com%',
  '%rumble.com/embed%',
  '%rumble_%',
  '%Rumble(%',
  '%dailymotion.com/embed/%',
  '%jwplatform.com/players/%',
  '%jwplatform.com/videos/%',
  '%jwplayer.com/players/%',
  '%jwplayer--floatingVideo%',
  '%reader-jwplayer-player%',
  '%floating_player_playlist_id%',
  '%facebook.com/plugins/video%',
  '%tiktok.com/v/%',
  '%tiktok.com/embed/%',
  '%player.twitch.tv%',
  '%bitchute.com/embed/%',
  '%streamable.com/e/%',
  '%streamable.com/o/%',
  '%odysee.com/$/embed/%'
]

function buildVideoClause(prefix: string = ''): { sql: string; params: string[] } {
  const p = prefix ? `${prefix}.` : ''
  const clauses: string[] = []
  const params: string[] = []

  for (const pattern of VIDEO_LINK_PATTERNS) {
    clauses.push(`${p}link LIKE ?`)
    params.push(pattern)
  }
  for (const pattern of VIDEO_CONTENT_PATTERNS) {
    clauses.push(`${p}content LIKE ?`)
    params.push(pattern)
  }

  return {
    sql: ` AND (${clauses.join(' OR ')})`,
    params
  }
}

// Priority and mute keywords intentionally inspect only the title and snippet,
// the same fields the renderer highlights and notification keyword filters see.
// Matching the full article HTML would be expensive and noisy.
const KEYWORD_MATCH = '(instr(search_text(a.title), ?) > 0 OR instr(search_text(a.snippet), ?) > 0)'
const SEARCH_MATCH = `(${['a.title', 'a.snippet', 'a.content', 'a.author', 'f.title']
  .map((column) => `instr(search_text(${column}), ?) > 0`)
  .join(' OR ')})`

function buildSearchClause(search: string): { sql: string; params: string[] } {
  const trimmed = search.trim()
  if (!trimmed) return { sql: '', params: [] }

  const tokens: string[] = []
  const regex = /"([^"]+)"|(\S+)/g
  let match: RegExpExecArray | null
  while ((match = regex.exec(trimmed)) !== null) {
    const token = (match[1] || match[2]).trim()
    if (token) tokens.push(token)
  }

  if (tokens.length === 0) return { sql: '', params: [] }

  const clauses: string[] = []
  const params: string[] = []

  for (const token of tokens) {
    clauses.push(SEARCH_MATCH)
    const term = normalizeSearchText(token)
    params.push(term, term, term, term, term)
  }

  return {
    sql: ` AND (${clauses.join(' AND ')})`,
    params
  }
}

const ARTICLE_FILTER_SOURCE =
  'FROM visible_articles a LEFT JOIN feeds f ON a.feedId = f.id WHERE 1=1'

function buildArticleFilters(query: ArticleQuery): { sql: string; params: (string | number)[] } {
  const {
    feedId,
    unreadOnly,
    readOnly,
    starredOnly,
    trashOnly,
    search,
    timeRange,
    hasVideo,
    priorityKeywords,
    muteKeywords
  } = query
  let sql = ''
  const params: (string | number)[] = []

  sql += trashOnly ? ' AND a.deletedAt IS NOT NULL' : ' AND a.deletedAt IS NULL'
  if (typeof feedId === 'string' && feedId) {
    sql += ' AND a.feedId = ?'
    params.push(feedId)
  }
  if (unreadOnly) {
    sql += ' AND a.read = 0'
  }
  if (readOnly) {
    sql += ' AND a.read = 1'
  }
  if (starredOnly) {
    sql += ' AND a.starred = 1'
  }
  if (typeof search === 'string' && search) {
    const searchClause = buildSearchClause(search)
    sql += searchClause.sql
    params.push(...searchClause.params)
  }

  if (timeRange === 'today') {
    const startOfToday = new Date()
    startOfToday.setHours(0, 0, 0, 0)
    sql += ' AND a.pubDate >= ?'
    params.push(startOfToday.getTime())
  } else if (timeRange === '24h') {
    sql += ' AND a.pubDate >= ?'
    params.push(Date.now() - 86400000)
  } else if (timeRange === 'week') {
    sql += ' AND a.pubDate >= ?'
    params.push(Date.now() - 7 * 86400000)
  }

  if (hasVideo) {
    sql += ' AND a.hasVideo = 1'
  }

  const priorityList = Array.isArray(priorityKeywords)
    ? priorityKeywords
        .filter((k): k is string => typeof k === 'string')
        .map((k) => k.trim())
        .filter(Boolean)
    : []
  if (priorityList.length > 0) {
    const orClauses = priorityList.map(() => KEYWORD_MATCH).join(' OR ')
    sql += ` AND (${orClauses})`
    for (const kw of priorityList) {
      const term = normalizeSearchText(kw)
      params.push(term, term)
    }
  }

  const muteList = Array.isArray(muteKeywords)
    ? muteKeywords
        .filter((k): k is string => typeof k === 'string')
        .map((k) => k.trim())
        .filter(Boolean)
    : []
  if (muteList.length > 0) {
    for (const kw of muteList) {
      sql += ` AND NOT ${KEYWORD_MATCH}`
      const term = normalizeSearchText(kw)
      params.push(term, term)
    }
  }

  return { sql, params }
}

export function getArticles(query: ArticleQuery = {}): Article[] {
  const rawLimit =
    typeof query.limit === 'number' && Number.isFinite(query.limit) ? query.limit : 100
  const rawOffset =
    typeof query.offset === 'number' && Number.isFinite(query.offset) ? query.offset : 0
  const limit = Math.min(20000, Math.max(0, Math.floor(rawLimit)))
  const offset = Math.max(0, Math.floor(rawOffset))
  const filters = buildArticleFilters(query)
  const orderBy = query.starredOnly
    ? 'ORDER BY (a.pinnedAt IS NOT NULL) DESC, a.pinnedAt DESC, a.pubDate DESC, a.id DESC'
    : 'ORDER BY a.pubDate DESC, a.id DESC'
  // The id tiebreaker keeps pagination deterministic when articles share a pubDate.
  const sql = `SELECT a.*, f.title as feedTitle, f.icon as feedIcon
    ${ARTICLE_FILTER_SOURCE}${filters.sql}
    ${orderBy} LIMIT ? OFFSET ?`
  return db.prepare(sql).all(...filters.params, limit, offset) as Article[]
}

// Build on the first count, after startup cleanup. A new connection (including
// a reopened profile) gets its own snapshot and triggers.
let countsConnection: Database.Database | undefined
function ensureCounts(): void {
  if (countsConnection === db) return
  db.transaction(() => db.exec(ARTICLE_COUNTS_SQL))()
  countsConnection = db
}

export function getArticleCount(query: Omit<ArticleQuery, 'limit' | 'offset'> = {}): number {
  const filters = buildArticleFilters(query)
  const needsText = query.search || query.priorityKeywords?.length || query.muteKeywords?.length
  if (!needsText) ensureCounts()
  const source = needsText ? ARTICLE_FILTER_SOURCE : 'FROM article_counts a WHERE 1=1'
  const sql = `SELECT COUNT(*) as c ${source}${filters.sql}`
  return (db.prepare(sql).get(...filters.params) as { c: number }).c
}

export interface FeedArticleCounts {
  unread: Record<string, number>
  total: Record<string, number>
  starred: number
  all: number
}

export function getUnreadCountByFeed(): FeedArticleCounts {
  ensureCounts()
  const rows = db
    .prepare(
      `
    SELECT feedId,
           COUNT(*) as total,
           SUM(CASE WHEN starred = 1 THEN 1 ELSE 0 END) as starred,
           SUM(CASE WHEN read = 0 THEN 1 ELSE 0 END) as unread
    FROM article_counts
    WHERE deletedAt IS NULL
    GROUP BY feedId
  `
    )
    .all() as { feedId: string; total: number; starred: number; unread: number }[]

  const unread: Record<string, number> = {}
  const total: Record<string, number> = {}
  let starred = 0
  let all = 0
  for (const row of rows) {
    unread[row.feedId] = row.unread
    total[row.feedId] = row.total
    starred += row.starred
    all += row.total
  }

  return { unread, total, starred, all }
}

export function insertArticles(
  articles: Omit<Article, 'feedTitle' | 'feedIcon'>[]
): Omit<Article, 'feedTitle' | 'feedIcon'>[] {
  const currentSettings = getSettings()
  const muteKeywords = (currentSettings.filters?.muteKeywords ?? [])
    .map((k) => normalizeSearchText(k.trim()))
    .filter(Boolean)
  const isAutoReadMute =
    currentSettings.filters?.muteAction === 'autoRead' && muteKeywords.length > 0

  const stmt = db.prepare(`
    INSERT OR IGNORE INTO articles (id, feedId, title, link, pubDate, content, snippet, author, thumbnail, read, starred, guid, hasVideo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `)
  const inserted: Omit<Article, 'feedTitle' | 'feedIcon'>[] = []
  db.transaction(() => {
    for (const a of articles) {
      try {
        if (
          hasRedditRemovalMarker(a.title, a.snippet) &&
          (isRedditSourceUrl(a.link) || isRedditSourceUrl(getFeedById(a.feedId)?.url))
        )
          continue
        let initialRead = 0
        if (isAutoReadMute) {
          const title = normalizeSearchText(a.title)
          const snippet = normalizeSearchText(a.snippet)
          initialRead = muteKeywords.some((kw) => title.includes(kw) || snippet.includes(kw))
            ? 1
            : 0
        }
        const hasVid = articleHasVideo(a) ? 1 : 0
        const result = stmt.run(
          a.id,
          a.feedId,
          a.title,
          a.link,
          a.pubDate,
          a.content,
          a.snippet,
          a.author ?? null,
          a.thumbnail ?? null,
          initialRead,
          a.guid,
          hasVid
        )
        if (result.changes > 0) inserted.push(a)
        else if (a.thumbnail && isRedditSourceUrl(a.link)) fillArticleThumbnail(a.id, a.thumbnail)
      } catch (err) {
        if ((err as { code?: string }).code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
          console.warn(`[DB] Skipping article ${a.id}: feed ${a.feedId} no longer exists`)
        } else {
          throw err
        }
      }
    }
  })()
  return inserted
}

export function markArticleRead(id: string, read: boolean): void {
  db.prepare('UPDATE articles SET read = ? WHERE id = ? AND deletedAt IS NULL').run(
    read ? 1 : 0,
    id
  )
}

export function deleteArticle(id: string): void {
  db.prepare('UPDATE articles SET deletedAt = ? WHERE id = ? AND deletedAt IS NULL').run(
    Date.now(),
    id
  )
}

export function deleteArticles(ids: string[]): void {
  if (!Array.isArray(ids)) return
  const safeIds = ids.filter((id): id is string => typeof id === 'string')
  if (safeIds.length === 0) return
  const placeholders = safeIds.map(() => '?').join(', ')
  db.prepare(
    `UPDATE articles SET deletedAt = ? WHERE id IN (${placeholders}) AND deletedAt IS NULL`
  ).run(Date.now(), ...safeIds)
}

export function restoreArticle(id: string): void {
  db.prepare('UPDATE articles SET deletedAt = NULL WHERE id = ? AND deletedAt IS NOT NULL').run(id)
}

export function restoreArticles(ids: string[]): void {
  if (!Array.isArray(ids)) return
  const safeIds = ids.filter((id): id is string => typeof id === 'string')
  if (safeIds.length === 0) return
  const placeholders = safeIds.map(() => '?').join(', ')
  db.prepare(
    `UPDATE articles SET deletedAt = NULL WHERE id IN (${placeholders}) AND deletedAt IS NOT NULL`
  ).run(...safeIds)
}

export function restoreAllTrash(): void {
  db.prepare('UPDATE articles SET deletedAt = NULL WHERE deletedAt IS NOT NULL').run()
}

export function purgeArticle(id: string): void {
  db.prepare('DELETE FROM articles WHERE id = ? AND deletedAt IS NOT NULL').run(id)
}

export function purgeArticles(ids: string[]): void {
  if (!Array.isArray(ids)) return
  const safeIds = ids.filter((id): id is string => typeof id === 'string')
  if (safeIds.length === 0) return
  const placeholders = safeIds.map(() => '?').join(', ')
  db.prepare(`DELETE FROM articles WHERE id IN (${placeholders}) AND deletedAt IS NOT NULL`).run(
    ...safeIds
  )
}

export function emptyTrash(): void {
  db.prepare('DELETE FROM articles WHERE deletedAt IS NOT NULL').run()
}

export function getTrashCount(): number {
  ensureCounts()
  return (
    db.prepare('SELECT COUNT(*) as c FROM article_counts WHERE deletedAt IS NOT NULL').get() as {
      c: number
    }
  ).c
}

export function markAllRead(feedId?: string): void {
  if (feedId) {
    db.prepare('UPDATE articles SET read = 1 WHERE feedId = ? AND deletedAt IS NULL').run(feedId)
  } else {
    db.prepare('UPDATE articles SET read = 1 WHERE deletedAt IS NULL').run()
  }
}

export function markAllFilteredRead(query: ArticleQuery | boolean = false): void {
  const filters = buildArticleFilters(typeof query === 'boolean' ? { starredOnly: query } : query)
  const sql = `UPDATE articles SET read = 1
    WHERE id IN (SELECT a.id ${ARTICLE_FILTER_SOURCE}${filters.sql})`
  db.prepare(sql).run(...filters.params)
}

export function deleteAllActiveArticles(starredOnly = false): void {
  const sql = starredOnly
    ? 'UPDATE articles SET deletedAt = ? WHERE deletedAt IS NULL AND starred = 1'
    : 'UPDATE articles SET deletedAt = ? WHERE deletedAt IS NULL'
  db.prepare(sql).run(Date.now())
}

export function deleteAllFilteredArticles(query: ArticleQuery = {}): void {
  const filters = buildArticleFilters(query)
  const sql = `UPDATE articles SET deletedAt = ?
    WHERE id IN (SELECT a.id ${ARTICLE_FILTER_SOURCE}${filters.sql})`
  db.prepare(sql).run(Date.now(), ...filters.params)
}

export function unstarAllArticles(): void {
  db.prepare(
    'UPDATE articles SET starred = 0, pinnedAt = NULL WHERE deletedAt IS NULL AND starred = 1'
  ).run()
}

export function starArticle(id: string, starred: boolean): void {
  if (starred) {
    db.prepare('UPDATE articles SET starred = 1 WHERE id = ? AND deletedAt IS NULL').run(id)
  } else {
    db.prepare(
      'UPDATE articles SET starred = 0, pinnedAt = NULL WHERE id = ? AND deletedAt IS NULL'
    ).run(id)
  }
}

export function pinArticle(id: string, pinned: boolean, pinnedAt?: number): number | null {
  if (pinned) {
    const ts = typeof pinnedAt === 'number' && Number.isFinite(pinnedAt) ? pinnedAt : Date.now()
    const result = db
      .prepare('UPDATE articles SET starred = 1, pinnedAt = ? WHERE id = ? AND deletedAt IS NULL')
      .run(ts, id)
    return result.changes > 0 ? ts : null
  }
  db.prepare('UPDATE articles SET pinnedAt = NULL WHERE id = ? AND deletedAt IS NULL').run(id)
  return null
}

export function getArticleById(id: string): Article | undefined {
  return db
    .prepare(
      `
    SELECT a.*, f.title as feedTitle, f.icon as feedIcon
    FROM visible_articles a LEFT JOIN feeds f ON a.feedId = f.id
    WHERE a.id = ?
  `
    )
    .get(id) as Article | undefined
}

export function fillArticleThumbnail(id: string, thumbnail: string): boolean {
  return (
    db
      .prepare(
        `
    UPDATE articles SET thumbnail = ?
    WHERE id = ? AND deletedAt IS NULL AND (thumbnail IS NULL OR thumbnail = '')
  `
      )
      .run(thumbnail, id).changes > 0
  )
}

export function cleanupOldArticles(
  days: number,
  scope: CleanupScope = 'all'
): { deletedArticles: number; purgedTrash: number } {
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000
  let query = 'DELETE FROM articles WHERE deletedAt IS NULL AND starred = 0 AND pubDate < ?'
  if (scope === 'read') {
    query =
      'DELETE FROM articles WHERE deletedAt IS NULL AND read = 1 AND starred = 0 AND pubDate < ?'
  } else if (scope === 'unread') {
    query =
      'DELETE FROM articles WHERE deletedAt IS NULL AND read = 0 AND starred = 0 AND pubDate < ?'
  }
  const result = db.prepare(query).run(cutoff)
  const purgedTrash = purgeOldTrash(TRASH_RETENTION_DAYS)

  if (result.changes > 0 || purgedTrash > 0) {
    try {
      db.pragma('wal_checkpoint(TRUNCATE)')
    } catch (err) {
      console.warn('[DB] wal_checkpoint warning:', err)
    }
  }

  return {
    deletedArticles: result.changes,
    purgedTrash
  }
}

export function purgeOldTrash(days: number): number {
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000
  const result = db
    .prepare('DELETE FROM articles WHERE deletedAt IS NOT NULL AND deletedAt < ?')
    .run(cutoff)
  return result.changes
}

export function getTodayArticles(): Article[] {
  const startOfDay = new Date()
  startOfDay.setHours(0, 0, 0, 0)
  return db
    .prepare(
      `
    SELECT a.*, f.title as feedTitle, f.icon as feedIcon
    FROM visible_articles a LEFT JOIN feeds f ON a.feedId = f.id
    WHERE a.deletedAt IS NULL AND a.pubDate >= ?
    ORDER BY a.pubDate DESC
  `
    )
    .all(startOfDay.getTime()) as Article[]
}

// ─── Notification History ──────────────────────────────────────────────────

export function getNotificationHistory(limit?: number): NotificationHistoryItem[] {
  const configuredLimit = getSettings().notifications?.historyLimit ?? 1000
  const fallbackLimit =
    typeof configuredLimit === 'number' && Number.isFinite(configuredLimit) && configuredLimit >= 0
      ? Math.floor(configuredLimit)
      : 1000
  const requested =
    typeof limit === 'number' && Number.isFinite(limit) ? Math.floor(limit) : undefined
  // A negative limit must not become SQLite's "no limit"; fall back to the
  // configured history size instead.
  const effectiveLimit = requested !== undefined && requested >= 0 ? requested : fallbackLimit
  if (effectiveLimit === 0) {
    return db
      .prepare(
        'SELECT * FROM visible_notification_history ORDER BY COALESCE(receivedAt, createdAt) DESC'
      )
      .all() as NotificationHistoryItem[]
  }
  return db
    .prepare(
      'SELECT * FROM visible_notification_history ORDER BY COALESCE(receivedAt, createdAt) DESC LIMIT ?'
    )
    .all(effectiveLimit) as NotificationHistoryItem[]
}

export function getNotificationHistoryTotalCount(): number {
  const row = db.prepare('SELECT COUNT(*) as c FROM visible_notification_history').get() as {
    c: number
  }
  return row ? row.c : 0
}

export function getRecentNotifications(
  limit = 15
): (NotificationHistoryItem & { feedId?: string })[] {
  return db
    .prepare(
      `
    SELECT nh.*, COALESCE(a.feedId, '') as feedId, COALESCE(nh.icon, f.icon, '') as icon
    FROM visible_notification_history nh
    LEFT JOIN articles a ON nh.articleId = a.id
    LEFT JOIN feeds f ON a.feedId = f.id
    ORDER BY COALESCE(nh.receivedAt, nh.createdAt) DESC
    LIMIT ?
  `
    )
    .all(limit) as (NotificationHistoryItem & { feedId?: string })[]
}

export function pruneNotificationHistory(limit: number): void {
  if (limit <= 0) return
  const total = getNotificationHistoryTotalCount()
  if (total > limit) {
    const excess = total - limit
    const lastChecked = getNotificationsLastChecked()
    // First try deleting oldest seen notifications so unseen ones stay intact
    const deletedSeen = db
      .prepare(
        `
      DELETE FROM notification_history
      WHERE id IN (
        SELECT id FROM visible_notification_history
        WHERE COALESCE(receivedAt, createdAt) <= ?
        ORDER BY COALESCE(receivedAt, createdAt) ASC
        LIMIT ?
      )
    `
      )
      .run(lastChecked, excess).changes

    const remainingExcess = excess - deletedSeen
    if (remainingExcess > 0) {
      // If there were not enough seen notifications, prune oldest overall to respect the hard limit
      db.prepare(
        `
        DELETE FROM notification_history WHERE id IN (
          SELECT id FROM visible_notification_history ORDER BY COALESCE(receivedAt, createdAt) ASC LIMIT ?
        )
      `
      ).run(remainingExcess)
    }
  }
}

export function addNotificationHistory(item: NotificationHistoryItem): void {
  addNotificationHistoryBatch([item])
}

export function addNotificationHistoryBatch(items: NotificationHistoryItem[]): void {
  if (items.length === 0) return
  const stmt = db.prepare(`
    INSERT OR REPLACE INTO notification_history (id, title, body, link, feedName, icon, thumbnail, articleId, createdAt, receivedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const dedupeStmt = db.prepare(`
    INSERT OR IGNORE INTO notified_articles (articleId, link, notifiedAt)
    VALUES (?, ?, ?)
  `)
  db.transaction(() => {
    for (const item of items) {
      const recAt = item.receivedAt ?? Date.now()
      stmt.run(
        item.id,
        item.title,
        item.body,
        item.link,
        item.feedName,
        item.icon ?? null,
        item.thumbnail ?? null,
        item.articleId ?? null,
        item.createdAt,
        recAt
      )
      if (item.articleId || item.link) {
        dedupeStmt.run(item.articleId ?? null, item.link ?? null, recAt)
      }
    }
  })()
  const limit = getSettings().notifications?.historyLimit ?? 1000
  if (limit > 0) {
    pruneNotificationHistory(limit)
  }
  // Cap persistent deduplication tracking to at most 10,000 items
  try {
    db.prepare(
      `
      DELETE FROM notified_articles WHERE id NOT IN (
        SELECT id FROM notified_articles ORDER BY notifiedAt DESC LIMIT 10000
      )
    `
    ).run()
  } catch {
    /* ignore */
  }
}

export function clearNotificationHistory(): void {
  db.prepare('DELETE FROM notification_history').run()
}

/**
 * Returns a Set of IDs from the provided candidate article IDs or links that
 * already exist in the notification history or deduplication record. Used to prevent
 * re-notifying articles (e.g. from feeds with no pubDate or re-discovered items),
 * even if the user clears their visible notification history log.
 */
export function getNotifiedArticleIds(
  candidateIds: string[],
  candidateLinks: string[]
): Set<string> {
  const notified = new Set<string>()
  if (candidateIds.length === 0 && candidateLinks.length === 0) return notified

  if (candidateIds.length > 0) {
    const idPlaceholders = candidateIds.map(() => '?').join(', ')
    const rows = db
      .prepare(
        `
        SELECT articleId FROM notified_articles WHERE articleId IN (${idPlaceholders})
        UNION
        SELECT articleId FROM notification_history WHERE articleId IN (${idPlaceholders})
      `
      )
      .all(...candidateIds, ...candidateIds) as { articleId: string }[]
    for (const r of rows) {
      if (r.articleId) notified.add(r.articleId)
    }
  }

  if (candidateLinks.length > 0) {
    const linkPlaceholders = candidateLinks.map(() => '?').join(', ')
    const rows = db
      .prepare(
        `
        SELECT link FROM notified_articles WHERE link IN (${linkPlaceholders})
        UNION
        SELECT link FROM notification_history WHERE link IN (${linkPlaceholders})
      `
      )
      .all(...candidateLinks, ...candidateLinks) as { link: string }[]
    for (const r of rows) {
      if (r.link) notified.add(r.link)
    }
  }

  return notified
}

/** Timestamp the user last opened the notification history (mirrors the main-window badge). */
export function getNotificationsLastChecked(): number {
  const row = db
    .prepare('SELECT value FROM settings WHERE key = ?')
    .get('notificationsLastChecked') as { value: string } | undefined
  return row ? Number(row.value) || 0 : 0
}

export function setNotificationsLastChecked(ts: number): void {
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(
    'notificationsLastChecked',
    String(ts)
  )
}

/** Count of notifications newer than the last "checked" time, same number as the top-bar badge. */
export function getUnseenNotificationCount(): number {
  const lastChecked = getNotificationsLastChecked()
  const row = db
    .prepare(
      'SELECT COUNT(*) as c FROM visible_notification_history WHERE COALESCE(receivedAt, createdAt) > ?'
    )
    .get(lastChecked) as { c: number }
  return row ? row.c : 0
}

// ─── Settings ──────────────────────────────────────────────────────────────

/**
 * Migrate legacy show/hide accelerators on load and apply the scope policy.
 * CyberFeeds originally used Alt+Shift+S, then Alt+S; both belong to other
 * apps today and the suite pattern is Alt+Shift+X, so saved defaults move to
 * Alt+Shift+R while a user's own custom accelerator is respected (a migration
 * never takes a combo already used by another shortcut of this app).
 * Show/Hide defaults to global, and the remaining shortcuts default to global
 * too, while users can switch any configurable shortcut to local app scope.
 */
export function getSettings(): AppSettings {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('app') as
    { value: string } | undefined
  if (!row) return DEFAULT_SETTINGS
  try {
    const parsed = JSON.parse(row.value) as Partial<AppSettings>
    // Profiles that predate the onboarding flag were set up long ago, so they
    // must never see the welcome wizard. Only fresh profiles (DEFAULT_SETTINGS)
    // start with onboardingDone: false.
    if (parsed.onboardingDone === undefined) parsed.onboardingDone = true
    const validTheme: AppSettings['theme'] =
      parsed.theme === 'grayscale' || parsed.theme === 'light' || parsed.theme === 'dark'
        ? parsed.theme
        : DEFAULT_SETTINGS.theme
    const shortcuts = normalizeShortcuts(parsed.shortcuts)
    // Legacy profiles stored the old show/hide combos: move them to the
    // current default unless another action already uses it.
    const comboFree = [shortcuts.notifications, shortcuts.settings, shortcuts.fetch].every(
      (s) => s.accelerator !== 'Alt+Shift+R'
    )
    if (
      (shortcuts.showHide.accelerator === 'Alt+Shift+S' ||
        shortcuts.showHide.accelerator === 'Alt+S') &&
      comboFree
    ) {
      shortcuts.showHide.accelerator = 'Alt+Shift+R'
    }
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      hasSeenTrayPinTip: Boolean(parsed.hasSeenTrayPinTip),
      theme: validTheme,
      tint: normalizeTintId(parsed.tint),
      colorIntensity: normalizeColorIntensity(parsed.colorIntensity),
      notifications: {
        ...DEFAULT_SETTINGS.notifications,
        ...parsed.notifications,
        popupScale: normalizeNotificationScale(parsed.notifications?.popupScale),
        popupWidth: normalizeNotificationWidth(parsed.notifications?.popupWidth)
      },
      shortcuts,
      filters: { ...DEFAULT_SETTINGS.filters, ...parsed.filters },
      autoBackup: { ...DEFAULT_SETTINGS.autoBackup, ...parsed.autoBackup },
      recentSearches: Array.isArray(parsed.recentSearches) ? parsed.recentSearches : []
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function saveSettings(settings: AppSettings): void {
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(
    'app',
    JSON.stringify(settings)
  )
  if (
    typeof settings.notifications?.historyLimit === 'number' &&
    settings.notifications.historyLimit > 0
  ) {
    pruneNotificationHistory(settings.notifications.historyLimit)
  }
}

// ─── Window State ──────────────────────────────────────────────────────────

export function getWindowState(): WindowState {
  // The row mirrors WindowState plus the JSON-encoded displayBounds column.
  type WindowStateRow = Omit<WindowState, 'displayBounds' | 'maximized'> & {
    displayBounds?: string | null
    maximized?: number
  }
  const row = db.prepare('SELECT * FROM window_state WHERE id = 1').get() as
    WindowStateRow | undefined
  if (!row) return { width: 1280, height: 800, maximized: true }
  let displayBounds: { x: number; y: number; width: number; height: number } | null = null
  if (row.displayBounds) {
    try {
      displayBounds = JSON.parse(String(row.displayBounds))
    } catch {
      /* ignore */
    }
  }
  return {
    x: row.x ?? undefined,
    y: row.y ?? undefined,
    width: row.width,
    height: row.height,
    maximized: row.maximized === 1,
    displayId: row.displayId ?? null,
    displayBounds
  }
}

export function saveWindowState(state: WindowState): void {
  db.prepare(
    `
    UPDATE window_state SET x=?, y=?, width=?, height=?, maximized=?, displayId=?, displayBounds=? WHERE id=1
  `
  ).run(
    state.x ?? null,
    state.y ?? null,
    state.width,
    state.height,
    state.maximized ? 1 : 0,
    state.displayId ?? null,
    state.displayBounds ? JSON.stringify(state.displayBounds) : null
  )
}

export function getDb(): Database.Database {
  return db
}

// ─── Backup & Restore ──────────────────────────────────────────────────────

export function getBackupData(): BackupData {
  return {
    version: 2,
    settings: getSettings(),
    folders: getFolders(),
    feeds: getFeeds(),
    starredArticles: db
      .prepare('SELECT * FROM articles WHERE starred = 1 AND deletedAt IS NULL')
      .all() as unknown as Article[]
  }
}

export function restoreBackupData(raw: unknown): void {
  const validation = validateBackupData(raw)
  if (!validation.ok) {
    // Validate before the transaction: the delete below must never run on a
    // file that is not a real backup.
    throw new Error(validation.error)
  }
  const data = validation.data

  db.transaction(() => {
    // Clear current data
    db.prepare('DELETE FROM feeds').run()
    db.prepare('DELETE FROM folders').run()
    db.prepare('DELETE FROM articles').run()

    for (const f of data.folders) {
      db.prepare('INSERT INTO folders (id, name, sortOrder) VALUES (?, ?, ?)').run(
        f.id,
        f.name,
        f.sortOrder
      )
    }

    for (const f of data.feeds) {
      db.prepare(
        `
        INSERT INTO feeds (id, title, url, link, folderId, icon, lastFetched, errorCount, disabled)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `
      ).run(
        f.id,
        f.title,
        f.url,
        f.link ?? null,
        f.folderId,
        f.icon ?? null,
        f.lastFetched ?? null,
        f.errorCount,
        f.disabled ? 1 : 0
      )
    }

    const stmt = db.prepare(`
      INSERT OR IGNORE INTO articles (id, feedId, title, link, pubDate, content, snippet, author, thumbnail, read, starred, pinnedAt, guid)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    for (const a of data.starredArticles) {
      stmt.run(
        a.id,
        a.feedId,
        a.title,
        a.link,
        a.pubDate,
        a.content,
        a.snippet,
        a.author ?? null,
        a.thumbnail ?? null,
        a.read,
        a.starred,
        a.starred ? (a.pinnedAt ?? null) : null,
        a.guid
      )
    }

    // Restore settings on top of the current ones so a partial backup keeps
    // every key it does not carry, and run them through the same sanitizer as
    // settings:save so a crafted backup cannot set executable paths.
    if (data.settings) {
      saveSettings(sanitizeRestoredSettings(getSettings(), data.settings))
    }
  })()
}
