import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isPublicHttpUrl, safeFetch } from '../src/main/safe-fetch.ts'

test('isPublicHttpUrl allows public web URLs and rejects local, private and non-http targets', () => {
  for (const allowed of [
    'https://example.com/feed.xml',
    'http://news.example.org/rss',
    'https://www.youtube.com/feeds/videos.xml?channel_id=UC123'
  ]) {
    assert.equal(isPublicHttpUrl(new URL(allowed)), true, allowed)
  }

  for (const blocked of [
    'http://localhost/',
    'http://api.localhost/',
    'http://printer.local/',
    'http://127.0.0.1:8080/',
    'http://10.0.0.5/',
    'http://169.254.169.254/latest/meta-data/',
    'http://192.168.1.1/',
    'http://[::1]/',
    'http://[fe80::1]/',
    'ftp://example.com/feed',
    'file:///etc/passwd',
    'https://user:pass@example.com/'
  ]) {
    assert.equal(isPublicHttpUrl(new URL(blocked)), false, blocked)
  }
})

test('safeFetch refuses private and malformed URLs before opening a connection', async () => {
  for (const url of [
    'http://127.0.0.1:9/',
    'http://169.254.169.254/latest/meta-data/',
    'http://localhost:9/',
    'file:///etc/passwd',
    'not a url'
  ]) {
    await assert.rejects(() => safeFetch(url), /Blocked|Invalid URL/, url)
  }
})
