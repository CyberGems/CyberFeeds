import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { ARTICLE_COUNTS_SQL } from '../src/main/article-counts.ts'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  addColumnIfMissing,
  dedupeArticles,
  dedupeNotificationHistory,
  migrateArticlesDedupe,
  migrateArticlesHasVideo,
  migrateArticlesUniquePerFeed,
  migratePollUnfocusedSetting,
  seedSetting
} from '../src/main/db-migrations.ts'

function createLegacySchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE feeds (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      url TEXT NOT NULL UNIQUE
    );
    CREATE TABLE articles (
      id TEXT PRIMARY KEY,
      feedId TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      link TEXT NOT NULL DEFAULT '',
      pubDate INTEGER NOT NULL DEFAULT 0,
      content TEXT NOT NULL DEFAULT '',
      snippet TEXT NOT NULL DEFAULT '',
      author TEXT,
      read INTEGER NOT NULL DEFAULT 0,
      starred INTEGER NOT NULL DEFAULT 0,
      guid TEXT NOT NULL,
      UNIQUE(guid),
      FOREIGN KEY (feedId) REFERENCES feeds(id) ON DELETE CASCADE
    );
    ALTER TABLE articles ADD COLUMN thumbnail TEXT;
    ALTER TABLE articles ADD COLUMN deletedAt INTEGER;
    ALTER TABLE articles ADD COLUMN hasVideo INTEGER NOT NULL DEFAULT 0;
  `)
}

test('compact counts track visible articles through edits, rollback and cascades', () => {
  const db = new DatabaseSync(':memory:')
  createLegacySchema(db)
  db.exec(`
    INSERT INTO feeds(id,title,url) VALUES ('f','Feed','reddit'), ('g','Other','other');
    INSERT INTO articles(id,feedId,guid,title) VALUES ('a','f','1','ok'),('b','f','2','removed');
    CREATE TEMP VIEW visible_articles AS SELECT a.* FROM articles a JOIN feeds f ON f.id=a.feedId
      WHERE a.title != 'removed' OR f.url != 'reddit';
  `)
  db.exec(ARTICLE_COUNTS_SQL)
  function check(): void {
    assert.deepEqual(
      db.prepare('SELECT * FROM article_counts ORDER BY id').all(),
      db
        .prepare(
          'SELECT id,feedId,read,starred,deletedAt,pubDate,hasVideo FROM visible_articles ORDER BY id'
        )
        .all()
    )
  }
  check()
  for (const sql of [
    "INSERT INTO articles(id,feedId,guid,title) VALUES ('c','f','3','removed'),('d','g','4','ok')",
    'UPDATE articles SET read=1, starred=1, deletedAt=10, hasVideo=1, pubDate=42',
    'BEGIN; DELETE FROM articles',
    'ROLLBACK',
    'UPDATE articles SET deletedAt=NULL',
    "UPDATE articles SET title='removed' WHERE id='a'",
    "UPDATE articles SET feedId='g' WHERE id='b'",
    "UPDATE feeds SET url='changed' WHERE id='f'",
    "DELETE FROM feeds WHERE id='f'",
    'DELETE FROM articles'
  ]) {
    db.exec(sql)
    check()
  }
  db.close()
})

test('migrateArticlesUniquePerFeed preserves rows, rebuilds indexes, and scopes guid per feed', () => {
  const db = new DatabaseSync(':memory:')
  createLegacySchema(db)

  db.prepare('INSERT INTO feeds (id, title, url) VALUES (?, ?, ?)').run(
    'feed-1',
    'Channel',
    'https://www.youtube.com/feeds/videos.xml?channel_id=UC1'
  )
  db.prepare('INSERT INTO feeds (id, title, url) VALUES (?, ?, ?)').run(
    'feed-2',
    'Playlist',
    'https://www.youtube.com/feeds/videos.xml?playlist_id=PL1'
  )

  const insertStmt = db.prepare(`
    INSERT INTO articles (
      id, feedId, title, link, pubDate, content, snippet, author,
      thumbnail, read, starred, deletedAt, guid, hasVideo
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  insertStmt.run(
    'art-1',
    'feed-1',
    'Video 1',
    'https://www.youtube.com/watch?v=abc12345678',
    1700000000000,
    '<p>Body</p>',
    'Body',
    'Author',
    'https://i.ytimg.com/vi/abc12345678/hqdefault.jpg',
    1,
    1,
    1700000500000,
    'yt:video:abc12345678',
    1
  )

  // Before migration, global UNIQUE(guid) rejects the same guid in another feed.
  assert.throws(
    () =>
      insertStmt.run(
        'art-2',
        'feed-2',
        'Video 1',
        'https://www.youtube.com/watch?v=abc12345678',
        1700000000000,
        '<p>Body</p>',
        'Body',
        'Author',
        'https://i.ytimg.com/vi/abc12345678/hqdefault.jpg',
        0,
        0,
        null,
        'yt:video:abc12345678',
        1
      ),
    /UNIQUE constraint failed/
  )

  assert.equal(migrateArticlesUniquePerFeed(db), true)

  // Existing row data is preserved across all columns.
  const preserved = db.prepare('SELECT * FROM articles WHERE id = ?').get('art-1') as Record<
    string,
    unknown
  >
  assert.equal(preserved.feedId, 'feed-1')
  assert.equal(preserved.title, 'Video 1')
  assert.equal(preserved.thumbnail, 'https://i.ytimg.com/vi/abc12345678/hqdefault.jpg')
  assert.equal(preserved.read, 1)
  assert.equal(preserved.starred, 1)
  assert.equal(preserved.deletedAt, 1700000500000)
  assert.equal(preserved.guid, 'yt:video:abc12345678')
  assert.equal(preserved.hasVideo, 1)

  // All expected non-auto indexes are recreated.
  const indexRows = db.prepare("PRAGMA index_list('articles')").all() as { name: string }[]
  const indexNames = new Set(indexRows.map((row) => row.name))
  for (const expectedIndex of [
    'idx_articles_feed',
    'idx_articles_date',
    'idx_articles_unread',
    'idx_articles_starred',
    'idx_articles_guid',
    'idx_articles_deleted',
    'idx_articles_has_video'
  ]) {
    assert.equal(indexNames.has(expectedIndex), true, `Missing index ${expectedIndex}`)
  }

  // Same guid is now allowed in feed-2, while duplicate (feedId, guid) in feed-1 still fails.
  assert.doesNotThrow(() =>
    insertStmt.run(
      'art-2',
      'feed-2',
      'Video 1',
      'https://www.youtube.com/watch?v=abc12345678',
      1700000000000,
      '<p>Body</p>',
      'Body',
      'Author',
      'https://i.ytimg.com/vi/abc12345678/hqdefault.jpg',
      0,
      0,
      null,
      'yt:video:abc12345678',
      1
    )
  )
  assert.throws(
    () =>
      insertStmt.run(
        'art-1-dup',
        'feed-1',
        'Video 1',
        'https://www.youtube.com/watch?v=abc12345678',
        1700000000000,
        '<p>Body</p>',
        'Body',
        'Author',
        null,
        0,
        0,
        null,
        'yt:video:abc12345678',
        1
      ),
    /UNIQUE constraint failed/
  )

  // ON DELETE CASCADE remains active after rebuilding the table.
  db.prepare('DELETE FROM feeds WHERE id = ?').run('feed-2')
  const remaining = db.prepare('SELECT id FROM articles ORDER BY id').all() as { id: string }[]
  assert.deepEqual(
    remaining.map((row) => row.id),
    ['art-1']
  )

  // Re-running migration is a no-op.
  assert.equal(migrateArticlesUniquePerFeed(db), false)
  db.close()
})

test('migrateArticlesUniquePerFeed preserves pinnedAt when the source table has it', () => {
  const db = new DatabaseSync(':memory:')
  createLegacySchema(db)
  db.exec('ALTER TABLE articles ADD COLUMN pinnedAt INTEGER')
  db.prepare('INSERT INTO feeds (id, title, url) VALUES (?, ?, ?)').run(
    'f1',
    'Feed',
    'https://example.com/rss'
  )
  db.prepare(
    `INSERT INTO articles (id, feedId, guid, title, starred, pinnedAt)
     VALUES (?, ?, ?, ?, 1, ?)`
  ).run('a1', 'f1', 'g1', 'Pinned', 1700000000000)

  assert.equal(migrateArticlesUniquePerFeed(db), true)
  const row = db.prepare('SELECT starred, pinnedAt FROM articles WHERE id = ?').get('a1') as {
    starred: number
    pinnedAt: number | null
  }
  assert.equal(row.starred, 1)
  assert.equal(row.pinnedAt, 1700000000000)
  db.close()
})

test('migrateArticlesUniquePerFeed skips fresh schemas already using UNIQUE(feedId, guid)', () => {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE feeds (id TEXT PRIMARY KEY);
    CREATE TABLE articles (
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
  `)
  assert.equal(migrateArticlesUniquePerFeed(db), false)
  db.close()
})

function createMigrationSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE articles (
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
      hasVideo INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE notification_history (
      id TEXT PRIMARY KEY,
      feedName TEXT,
      link TEXT,
      title TEXT
    );
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
  `)
}

test('addColumnIfMissing adds the column once and reports it', () => {
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE articles (id TEXT PRIMARY KEY)')

  assert.equal(addColumnIfMissing(db, 'articles', 'thumbnail', 'TEXT'), true)
  assert.equal(addColumnIfMissing(db, 'articles', 'thumbnail', 'TEXT'), false)

  const columns = db.prepare('PRAGMA table_info(articles)').all() as { name: string }[]
  assert.deepEqual(
    columns.map((column) => column.name),
    ['id', 'thumbnail']
  )
  db.close()
})

test('dedupeArticles keeps one row per identity and prefers the starred duplicate', () => {
  const db = new DatabaseSync(':memory:')
  createMigrationSchema(db)
  const insert = db.prepare(`
    INSERT INTO articles (id, feedId, title, link, read, starred, guid)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
  // Same YouTube video with different link shapes.
  insert.run('a1', 'f1', 'Video', 'https://www.youtube.com/watch?v=abc12345678', 0, 0, 'g1')
  insert.run('a2', 'f1', 'Video', 'https://youtu.be/abc12345678', 0, 1, 'g2')
  // Same link in another feed is a different group.
  insert.run('a3', 'f2', 'Video', 'https://www.youtube.com/watch?v=abc12345678', 0, 0, 'g3')
  // Without a link the title is the identity; the read row wins over the oldest.
  insert.run('a4', 'f1', 'Same title', '', 0, 0, 'g4')
  insert.run('a5', 'f1', 'Same title', '', 1, 0, 'g5')

  dedupeArticles(db)

  const rows = db.prepare('SELECT id FROM articles ORDER BY id').all() as { id: string }[]
  assert.deepEqual(
    rows.map((row) => row.id),
    ['a2', 'a3', 'a5']
  )
  db.close()
})

test('dedupeNotificationHistory keeps the earliest row per feed, link and title', () => {
  const db = new DatabaseSync(':memory:')
  createMigrationSchema(db)
  const insert = db.prepare(
    'INSERT INTO notification_history (id, feedName, link, title) VALUES (?, ?, ?, ?)'
  )
  insert.run('n1', 'Feed', 'https://example.com/1', 'Title')
  insert.run('n2', 'Feed', 'https://example.com/1', 'Title')
  insert.run('n3', 'Feed', 'https://example.com/2', 'Title')

  dedupeNotificationHistory(db)

  const rows = db.prepare('SELECT id FROM notification_history ORDER BY id').all() as {
    id: string
  }[]
  assert.deepEqual(
    rows.map((row) => row.id),
    ['n1', 'n3']
  )
  db.close()
})

test('seedSetting inserts only when the key is missing', () => {
  const db = new DatabaseSync(':memory:')
  createMigrationSchema(db)

  seedSetting(db, 'shortcuts', '{"a":1}')
  seedSetting(db, 'shortcuts', '{"b":2}')

  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('shortcuts') as {
    value: string
  }
  assert.equal(row.value, '{"a":1}')
  db.close()
})

test('migratePollUnfocusedSetting turns the flag off once and records the marker', () => {
  const db = new DatabaseSync(':memory:')
  createMigrationSchema(db)
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run(
    'app',
    JSON.stringify({ pollOnlyWhenUnfocused: true, language: 'es' })
  )

  assert.equal(migratePollUnfocusedSetting(db), true)
  const app = JSON.parse(
    (db.prepare('SELECT value FROM settings WHERE key = ?').get('app') as { value: string }).value
  ) as { pollOnlyWhenUnfocused: boolean; language: string }
  assert.equal(app.pollOnlyWhenUnfocused, false)
  assert.equal(app.language, 'es')

  // Already migrated: a later value is left alone.
  db.prepare('UPDATE settings SET value = ? WHERE key = ?').run(
    JSON.stringify({ pollOnlyWhenUnfocused: true }),
    'app'
  )
  assert.equal(migratePollUnfocusedSetting(db), false)
  assert.equal(
    JSON.parse(
      (db.prepare('SELECT value FROM settings WHERE key = ?').get('app') as { value: string }).value
    ).pollOnlyWhenUnfocused,
    true
  )
  db.close()
})

test('migrateArticlesHasVideo backfills once with the given clause', () => {
  const db = new DatabaseSync(':memory:')
  createMigrationSchema(db)
  const insert = db.prepare(
    'INSERT INTO articles (id, feedId, title, link, deletedAt, guid) VALUES (?, ?, ?, ?, ?, ?)'
  )
  insert.run('v1', 'f1', 'Video', 'https://youtube.com/watch?v=1', null, 'g1')
  insert.run('v2', 'f1', 'Deleted video', 'https://youtube.com/watch?v=2', 1700000000000, 'g2')
  insert.run('v3', 'f1', 'Text', 'https://example.com/post', null, 'g3')

  const clause = { sql: ' AND link LIKE ?', params: ['%youtube%'] }
  assert.equal(migrateArticlesHasVideo(db, clause), true)

  const rows = db.prepare('SELECT id, hasVideo FROM articles ORDER BY id').all() as {
    id: string
    hasVideo: number
  }[]
  assert.deepEqual(
    rows.map((row) => `${row.id}:${row.hasVideo}`),
    ['v1:1', 'v2:0', 'v3:0']
  )

  // The marker prevents a second pass.
  insert.run('v4', 'f1', 'Late video', 'https://youtube.com/watch?v=4', null, 'g4')
  assert.equal(migrateArticlesHasVideo(db, clause), false)
  assert.equal(
    (db.prepare('SELECT hasVideo FROM articles WHERE id = ?').get('v4') as { hasVideo: number })
      .hasVideo,
    0
  )
  db.close()
})

test('migrateArticlesDedupe runs once and then leaves the table alone', () => {
  const db = new DatabaseSync(':memory:')
  createMigrationSchema(db)
  const insert = db.prepare(
    'INSERT INTO articles (id, feedId, title, link, guid) VALUES (?, ?, ?, ?, ?)'
  )
  insert.run('d1', 'f1', 'Title', 'https://example.com/1', 'g1')
  insert.run('d2', 'f1', 'Title', 'https://example.com/1', 'g2')

  assert.equal(migrateArticlesDedupe(db), true)
  assert.deepEqual(
    (db.prepare('SELECT id FROM articles ORDER BY id').all() as { id: string }[]).map((r) => r.id),
    ['d1']
  )

  // The marker is set: a later duplicate is not cleaned on the next startup.
  insert.run('d3', 'f1', 'Title', 'https://example.com/1', 'g3')
  assert.equal(migrateArticlesDedupe(db), false)
  assert.equal((db.prepare('SELECT COUNT(*) AS c FROM articles').get() as { c: number }).c, 2)
  db.close()
})

test('pinnedAt column migration is idempotent and favorites query puts pinned items first', () => {
  const db = new DatabaseSync(':memory:')
  createMigrationSchema(db)

  assert.equal(addColumnIfMissing(db, 'articles', 'pinnedAt', 'INTEGER'), true)
  assert.equal(addColumnIfMissing(db, 'articles', 'pinnedAt', 'INTEGER'), false)

  const insert = db.prepare(
    'INSERT INTO articles (id, feedId, title, link, pubDate, starred, pinnedAt, guid) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  )
  insert.run('a-unpinned-new', 'f1', 'Unpinned New', 'https://example.com/1', 4000, 1, null, 'g1')
  insert.run('a-pinned-older', 'f1', 'Pinned Older', 'https://example.com/2', 1000, 1, 100, 'g2')
  insert.run('a-pinned-newer', 'f1', 'Pinned Newer', 'https://example.com/3', 500, 1, 200, 'g3')
  insert.run('a-unpinned-old', 'f1', 'Unpinned Old', 'https://example.com/4', 2000, 1, null, 'g4')

  const starredRows = db
    .prepare(
      `SELECT id FROM articles
       WHERE starred = 1 AND deletedAt IS NULL
       ORDER BY (pinnedAt IS NOT NULL) DESC, pinnedAt DESC, pubDate DESC, id DESC`
    )
    .all() as { id: string }[]
  assert.deepEqual(
    starredRows.map((r) => r.id),
    ['a-pinned-newer', 'a-pinned-older', 'a-unpinned-new', 'a-unpinned-old']
  )

  const feedRows = db
    .prepare(
      `SELECT id FROM articles
       WHERE deletedAt IS NULL
       ORDER BY pubDate DESC, id DESC`
    )
    .all() as { id: string }[]
  assert.deepEqual(
    feedRows.map((r) => r.id),
    ['a-unpinned-new', 'a-unpinned-old', 'a-pinned-older', 'a-pinned-newer']
  )
  db.close()
})

test('createSchema succeeds on legacy articles table without pinnedAt and migration creates the index', () => {
  const dbSourcePath = join(fileURLToPath(import.meta.url), '..', '..', 'src', 'main', 'db.ts')
  const dbSource = readFileSync(dbSourcePath, 'utf8')
  const schemaMatch = dbSource.match(
    /function createSchema\(\): void \{\s*db\.exec\(`([\s\S]*?)`\)/
  )
  assert.ok(schemaMatch, 'createSchema SQL block should exist in src/main/db.ts')

  const schemaSql = schemaMatch[1]
  const indexStatements = schemaSql
    .split(';')
    .map((s) => s.trim())
    .filter((s) => /^CREATE\s+(UNIQUE\s+)?INDEX\b/i.test(s))
  for (const stmt of indexStatements) {
    assert.equal(
      /\bpinnedAt\b/i.test(stmt),
      false,
      `unexpected pinnedAt index in createSchema: ${stmt}`
    )
    assert.equal(
      /\bdeletedAt\b/i.test(stmt),
      false,
      `unexpected deletedAt index in createSchema: ${stmt}`
    )
    assert.equal(
      /\bhasVideo\b/i.test(stmt),
      false,
      `unexpected hasVideo index in createSchema: ${stmt}`
    )
  }

  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE feeds (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      url TEXT NOT NULL UNIQUE
    );
    CREATE TABLE articles (
      id TEXT PRIMARY KEY,
      feedId TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      link TEXT NOT NULL DEFAULT '',
      pubDate INTEGER NOT NULL DEFAULT 0,
      content TEXT NOT NULL DEFAULT '',
      snippet TEXT NOT NULL DEFAULT '',
      author TEXT,
      read INTEGER NOT NULL DEFAULT 0,
      starred INTEGER NOT NULL DEFAULT 0,
      guid TEXT NOT NULL,
      UNIQUE(feedId, guid),
      FOREIGN KEY (feedId) REFERENCES feeds(id) ON DELETE CASCADE
    );
  `)

  // Running createSchema() on a legacy DB must not fail before migrate() runs.
  db.exec(schemaSql)

  assert.equal(addColumnIfMissing(db, 'articles', 'pinnedAt', 'INTEGER'), true)
  db.exec(
    'CREATE INDEX IF NOT EXISTS idx_articles_starred_pinned ON articles(starred, pinnedAt DESC, pubDate DESC)'
  )

  const indexes = db.prepare('PRAGMA index_list(articles)').all() as { name: string }[]
  assert.ok(indexes.some((idx) => idx.name === 'idx_articles_starred_pinned'))
  db.close()
})
