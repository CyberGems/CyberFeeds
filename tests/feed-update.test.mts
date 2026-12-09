import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizeFeedUpdate } from '../src/main/feed-update.ts'

test('keeps whitelisted columns and converts disabled to 0/1', () => {
  const result = normalizeFeedUpdate({
    id: 'feed-1',
    title: 'New title',
    url: 'https://example.com/feed',
    disabled: true,
    errorCount: 2
  })

  assert.deepEqual(result.columns, ['title', 'url', 'disabled', 'errorCount'])
  assert.deepEqual(result.values, ['New title', 'https://example.com/feed', 1, 2])
  assert.deepEqual(result.rejected, [])
})

test('drops unknown keys, including SQL fragments', () => {
  const result = normalizeFeedUpdate({
    id: 'feed-1',
    title: 'ok',
    "title = 'x' WHERE 1=1 --": 'boom',
    'folderId = (SELECT 1)': 'boom'
  })

  assert.deepEqual(result.columns, ['title'])
  assert.deepEqual(result.values, ['ok'])
  assert.deepEqual(result.rejected, ["title = 'x' WHERE 1=1 --", 'folderId = (SELECT 1)'])
})

test('returns no columns when every key is rejected', () => {
  const result = normalizeFeedUpdate({ nope: 1, id: 'feed-1' })
  assert.deepEqual(result.columns, [])
  assert.deepEqual(result.values, [])
  assert.deepEqual(result.rejected, ['nope'])
})

test('maps non scalar values to null instead of passing objects through', () => {
  const result = normalizeFeedUpdate({ icon: { nested: true }, link: null, lastFetched: 123 })
  assert.deepEqual(result.columns, ['icon', 'link', 'lastFetched'])
  assert.deepEqual(result.values, [null, null, 123])
})

test('disabled false becomes 0', () => {
  const result = normalizeFeedUpdate({ disabled: false })
  assert.deepEqual(result.values, [0])
})
