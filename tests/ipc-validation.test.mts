import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  MAX_ARTICLE_LIMIT,
  sanitizeArticleQuery,
  sanitizeStringArray
} from '../src/main/ipc-validation.ts'

test('sanitizeArticleQuery clamps limit and offset and drops invalid values', () => {
  assert.deepEqual(sanitizeArticleQuery({ limit: -1, offset: -5 }), {
    limit: 0,
    offset: 0
  })
  assert.equal(sanitizeArticleQuery({ limit: 1_000_000 }).limit, MAX_ARTICLE_LIMIT)
  assert.equal(sanitizeArticleQuery({ limit: 12.9, offset: 4.8 }).limit, 12)
  assert.equal(sanitizeArticleQuery({ limit: 'all' }).limit, undefined)

  const query = sanitizeArticleQuery({
    feedId: 'f1',
    search: 'rust',
    trashOnly: true,
    readOnly: 'yes',
    timeRange: 'forever',
    priorityKeywords: ['rust', 2, null],
    muteKeywords: 'oops'
  })
  assert.deepEqual(query, {
    feedId: 'f1',
    search: 'rust',
    trashOnly: true,
    priorityKeywords: ['rust']
  })
})

test('sanitizeArticleQuery tolerates non-object payloads', () => {
  for (const value of [null, undefined, 'query', 42, []]) {
    assert.deepEqual(sanitizeArticleQuery(value), {})
  }
})

test('sanitizeStringArray keeps only strings', () => {
  assert.deepEqual(sanitizeStringArray(['a', 1, null, 'b']), ['a', 'b'])
  assert.deepEqual(sanitizeStringArray('a'), [])
})
