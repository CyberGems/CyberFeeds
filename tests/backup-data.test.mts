import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validateBackupData } from '../src/main/backup-data.ts'

const feed = { id: 'f1', title: 'Feed', url: 'https://example.com/rss' }
const article = { id: 'a1', feedId: 'f1', guid: 'g1', title: 'Hello' }

test('accepts a version 2 backup and normalizes optional fields', () => {
  const result = validateBackupData({
    version: 2,
    settings: { language: 'es' },
    folders: [{ id: 'd1', name: 'Folder' }],
    feeds: [{ ...feed, disabled: true, errorCount: 'bad' }],
    starredArticles: [{ ...article, read: true, starred: undefined }],
    extra: 'ignored'
  })

  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.data.version, 2)
  assert.deepEqual(result.data.folders, [{ id: 'd1', name: 'Folder', sortOrder: 0 }])
  assert.equal(result.data.feeds[0].folderId, '')
  assert.equal(result.data.feeds[0].errorCount, 0)
  assert.equal(result.data.feeds[0].disabled, true)
  assert.equal(result.data.starredArticles[0].read, 1)
  assert.equal(result.data.starredArticles[0].starred, 1)
})

test('accepts a legacy backup without version', () => {
  const result = validateBackupData({ feeds: [feed] })
  assert.equal(result.ok, true)
  if (result.ok) assert.equal(result.data.version, 1)
})

test('accepts an empty library backup', () => {
  const result = validateBackupData({ version: 2, feeds: [] })
  assert.equal(result.ok, true)
})

test('rejects values that are not an object', () => {
  for (const value of [null, undefined, 'backup', 42, [feed]]) {
    const result = validateBackupData(value)
    assert.equal(result.ok, false, `expected ${JSON.stringify(value)} to be rejected`)
  }
})

test('rejects an unknown or non numeric version', () => {
  assert.equal(validateBackupData({ version: 99, feeds: [] }).ok, false)
  assert.equal(validateBackupData({ version: '2', feeds: [] }).ok, false)
})

test('rejects a payload without a feeds list', () => {
  assert.equal(validateBackupData({ version: 2 }).ok, false)
  assert.equal(validateBackupData({ version: 2, feeds: 'nope' }).ok, false)
})

test('rejects malformed top-level lists and settings', () => {
  assert.equal(validateBackupData({ version: 2, feeds: [], folders: {} }).ok, false)
  assert.equal(validateBackupData({ version: 2, feeds: [], starredArticles: 'x' }).ok, false)
  assert.equal(validateBackupData({ version: 2, feeds: [], settings: 'x' }).ok, false)
  assert.equal(validateBackupData({ version: 2, feeds: [], settings: [1] }).ok, false)
})

test('rejects feeds without id, title or url', () => {
  assert.equal(validateBackupData({ version: 2, feeds: [{ title: 'x', url: 'u' }] }).ok, false)
  assert.equal(validateBackupData({ version: 2, feeds: [{ id: 'x', url: 'u' }] }).ok, false)
  assert.equal(validateBackupData({ version: 2, feeds: [{ id: 'x', title: 't' }] }).ok, false)
})

test('rejects folders and articles without their identity fields', () => {
  assert.equal(validateBackupData({ version: 2, feeds: [], folders: [{ id: 'd' }] }).ok, false)
  assert.equal(
    validateBackupData({ version: 2, feeds: [], starredArticles: [{ id: 'a', feedId: 'f' }] }).ok,
    false
  )
})

test('reports the index of the invalid entry', () => {
  const result = validateBackupData({ version: 2, feeds: [feed, { id: 'broken' }] })
  assert.equal(result.ok, false)
  if (!result.ok) assert.match(result.error, /index 1/)
})
