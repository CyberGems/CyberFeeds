/**
 * Pure SQLite schema migration helpers (no Electron imports) so they can be
 * verified directly against an in-memory SQLite database in Node tests.
 */

export interface SqliteLike {
  exec(sql: string): unknown
  prepare(sql: string): {
    all(...params: unknown[]): unknown[]
    get(...params: unknown[]): unknown
    run(...params: unknown[]): unknown
  }
}

interface IndexListRow {
  name: string
  unique: number
}

interface IndexInfoRow {
  seqno: number
  name: string | null
}

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`
}

/** Adds a column only when it is missing, so a real failure is not hidden. */
export function addColumnIfMissing(
  db: SqliteLike,
  table: string,
  column: string,
  definition: string
): boolean {
  const columns = db.prepare(`PRAGMA table_info(${quoteIdentifier(table)})`).all() as {
    name: string
  }[]
  if (columns.some((existing) => existing.name === column)) return false
  db.exec(
    `ALTER TABLE ${quoteIdentifier(table)} ADD COLUMN ${quoteIdentifier(column)} ${definition}`
  )
  return true
}

/**
 * Removes duplicate articles, keeping one row per feed and article identity.
 *
 * Identity is the YouTube video id when the link points at YouTube, the link
 * otherwise, or the title when there is no link. Among duplicates the starred
 * row wins, then the read one, then the oldest, so a favorite is never the
 * row that gets deleted.
 */
export function dedupeArticles(db: SqliteLike): void {
  db.exec(`
    DELETE FROM articles
    WHERE rowid NOT IN (
      SELECT rowid FROM (
        SELECT
          rowid,
          ROW_NUMBER() OVER (
            PARTITION BY feedId, CASE
              WHEN link LIKE '%youtube.com/watch?v=%' THEN SUBSTR(link, INSTR(link, 'v=') + 2, 11)
              WHEN link LIKE '%youtu.be/%' THEN SUBSTR(link, INSTR(link, 'youtu.be/') + 9, 11)
              WHEN link != '' THEN link
              ELSE title
            END
            ORDER BY starred DESC, read DESC, rowid ASC
          ) AS rn
        FROM articles
      )
      WHERE rn = 1
    )
  `)
}

export function dedupeNotificationHistory(db: SqliteLike): void {
  db.exec(`
    DELETE FROM notification_history
    WHERE rowid NOT IN (
      SELECT MIN(rowid)
      FROM notification_history
      GROUP BY feedName, link, title
    )
  `)
}

/**
 * One-shot wrapper around {@link dedupeArticles}.
 *
 * The dedupe scans the whole table, and after `UNIQUE(feedId, guid)` is in
 * place there is nothing left for it to clean on every startup, so it runs once
 * and records a marker.
 */
export function migrateArticlesDedupe(db: SqliteLike): boolean {
  const done = db.prepare('SELECT value FROM settings WHERE key = ?').get('mig_articles_dedupe_v2')
  if (done) return false
  dedupeArticles(db)
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(
    'mig_articles_dedupe_v2',
    '1'
  )
  return true
}

export function seedSetting(db: SqliteLike, key: string, value: string): void {
  db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)').run(key, value)
}

/** One-shot: turns off pollOnlyWhenUnfocused once and records the marker. */
export function migratePollUnfocusedSetting(db: SqliteLike): boolean {
  const done = db.prepare('SELECT value FROM settings WHERE key = ?').get('mig_poll_unfocused_v2')
  if (done) return false
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('app') as
    { value: string } | undefined
  if (row) {
    const parsed = JSON.parse(row.value)
    parsed.pollOnlyWhenUnfocused = false
    db.prepare('UPDATE settings SET value = ? WHERE key = ?').run(JSON.stringify(parsed), 'app')
  }
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(
    'mig_poll_unfocused_v2',
    '1'
  )
  return true
}

/** One-shot: backfills hasVideo for existing rows using the caller's clause. */
export function migrateArticlesHasVideo(
  db: SqliteLike,
  videoClause: { sql: string; params: string[] }
): boolean {
  const done = db
    .prepare('SELECT value FROM settings WHERE key = ?')
    .get('mig_articles_has_video_v1')
  if (done) return false
  db.prepare(`UPDATE articles SET hasVideo = 1 WHERE deletedAt IS NULL ${videoClause.sql}`).run(
    ...videoClause.params
  )
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(
    'mig_articles_has_video_v1',
    '1'
  )
  return true
}

function getUniqueIndexColumnSets(db: SqliteLike, tableName: string): string[][] {
  const indexes = db
    .prepare(`PRAGMA index_list(${quoteIdentifier(tableName)})`)
    .all() as IndexListRow[]
  const uniqueSets: string[][] = []
  for (const idx of indexes) {
    if (idx.unique !== 1) continue
    const cols = (
      db.prepare(`PRAGMA index_info(${quoteIdentifier(idx.name)})`).all() as IndexInfoRow[]
    )
      .slice()
      .sort((a, b) => a.seqno - b.seqno)
      .map((col) => col.name)
      .filter((name): name is string => typeof name === 'string')
    if (cols.length > 0) uniqueSets.push(cols)
  }
  return uniqueSets
}

/**
 * Rebuild `articles` so `guid` uniqueness is scoped per feed (`UNIQUE(feedId, guid)`)
 * instead of globally across the entire table. Returns `true` if a migration ran.
 */
export function migrateArticlesUniquePerFeed(db: SqliteLike): boolean {
  const uniqueSets = getUniqueIndexColumnSets(db, 'articles')
  const hasGlobalGuidUnique = uniqueSets.some((cols) => cols.length === 1 && cols[0] === 'guid')
  const hasPerFeedGuidUnique = uniqueSets.some(
    (cols) => cols.length === 2 && cols[0] === 'feedId' && cols[1] === 'guid'
  )

  if (!hasGlobalGuidUnique && hasPerFeedGuidUnique) {
    return false
  }

  // Older profiles may not have pinnedAt yet (the caller adds it before this
  // migration), so copy it only when the source table already has the column.
  const existingColumns = new Set(
    (db.prepare('PRAGMA table_info(articles)').all() as { name: string }[]).map(
      (column) => column.name
    )
  )
  const pinnedAtSelect = existingColumns.has('pinnedAt') ? 'COALESCE(pinnedAt, NULL)' : 'NULL'

  const fkRow = db.prepare('PRAGMA foreign_keys').get() as { foreign_keys?: number } | undefined
  const fkWasOn = fkRow?.foreign_keys === 1

  // SQLite silently ignores PRAGMA foreign_keys changes inside a transaction.
  if (fkWasOn) {
    db.exec('PRAGMA foreign_keys = OFF;')
  }

  try {
    db.exec('BEGIN IMMEDIATE;')
    try {
      db.exec(`
        DROP TABLE IF EXISTS articles_new;

        CREATE TABLE articles_new (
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

        INSERT INTO articles_new (
          id, feedId, title, link, pubDate, content, snippet, author,
          thumbnail, read, starred, pinnedAt, deletedAt, guid, hasVideo
        )
        SELECT
          id, feedId, title, link, pubDate, content, snippet, author,
          thumbnail, read, starred, ${pinnedAtSelect}, deletedAt, guid, COALESCE(hasVideo, 0)
        FROM articles;

        DROP TABLE articles;
        ALTER TABLE articles_new RENAME TO articles;

        CREATE INDEX IF NOT EXISTS idx_articles_feed ON articles(feedId);
        CREATE INDEX IF NOT EXISTS idx_articles_date ON articles(pubDate DESC);
        CREATE INDEX IF NOT EXISTS idx_articles_unread ON articles(read, pubDate DESC);
        CREATE INDEX IF NOT EXISTS idx_articles_starred ON articles(starred, pubDate DESC);
        CREATE INDEX IF NOT EXISTS idx_articles_guid ON articles(guid);
        CREATE INDEX IF NOT EXISTS idx_articles_deleted ON articles(deletedAt);
        CREATE INDEX IF NOT EXISTS idx_articles_has_video ON articles(hasVideo, pubDate DESC);
      `)
      db.exec('COMMIT;')
    } catch (err) {
      try {
        db.exec('ROLLBACK;')
      } catch {
        /* ignore rollback failure */
      }
      throw err
    }
  } finally {
    if (fkWasOn) {
      db.exec('PRAGMA foreign_keys = ON;')
    }
  }

  return true
}
