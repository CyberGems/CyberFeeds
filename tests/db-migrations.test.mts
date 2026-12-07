import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { migrateArticlesUniquePerFeed } from '../src/main/db-migrations.ts'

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
