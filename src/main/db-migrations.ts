/**
 * Pure SQLite schema migration helpers (no Electron imports) so they can be
 * verified directly against an in-memory SQLite database in Node tests.
 */

export interface SqliteLike {
  exec(sql: string): unknown
  prepare(sql: string): {
    all(...params: unknown[]): unknown[]
    get(...params: unknown[]): unknown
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
          deletedAt INTEGER,
          guid TEXT NOT NULL,
          hasVideo INTEGER NOT NULL DEFAULT 0,
          UNIQUE(feedId, guid),
          FOREIGN KEY (feedId) REFERENCES feeds(id) ON DELETE CASCADE
        );

        INSERT INTO articles_new (
          id, feedId, title, link, pubDate, content, snippet, author,
          thumbnail, read, starred, deletedAt, guid, hasVideo
        )
        SELECT
          id, feedId, title, link, pubDate, content, snippet, author,
          thumbnail, read, starred, deletedAt, guid, COALESCE(hasVideo, 0)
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
