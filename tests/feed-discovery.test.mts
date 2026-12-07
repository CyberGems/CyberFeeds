import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  assertValidYouTubeFeedResponse,
  discoverFeedUrlFromHtml,
  hasValidFeedRoot,
  isHtmlDocument
} from '../src/shared/feed-discovery.ts'

test('discoverFeedUrlFromHtml handles any attribute order', () => {
  const base = 'https://example.com/blog/'

  const relFirst =
    '<html><head><link rel="alternate" type="application/rss+xml" href="https://example.com/rss.xml"></head></html>'
  assert.equal(discoverFeedUrlFromHtml(relFirst, base), 'https://example.com/rss.xml')

  const typeFirst =
    "<html><head><link type='application/atom+xml' rel='alternate' href='/atom.xml'></head></html>"
  assert.equal(discoverFeedUrlFromHtml(typeFirst, base), 'https://example.com/atom.xml')

  const hrefFirst =
    '<html><head><link href="feed.xml?a=1&amp;b=2" rel="alternate" type="application/rss+xml"></head></html>'
  assert.equal(
    discoverFeedUrlFromHtml(hrefFirst, base),
    'https://example.com/blog/feed.xml?a=1&b=2'
  )
})

test('discoverFeedUrlFromHtml ignores non-feed links and unsafe schemes', () => {
  const base = 'https://example.com/'
  const html = `
    <html><head>
      <link rel="stylesheet" type="text/css" href="/app.css">
      <link rel="alternate" type="text/html" href="/es/">
      <link rel="alternate" type="application/rss+xml" href="javascript:alert(1)">
    </head></html>
  `
  assert.equal(discoverFeedUrlFromHtml(html, base), null)
})

test('isHtmlDocument detects HTML documents and ignores XML feeds', () => {
  assert.equal(isHtmlDocument('  <!DOCTYPE html><html></html>'), true)
  assert.equal(isHtmlDocument('\n<html lang="en"><body></body></html>'), true)
  assert.equal(isHtmlDocument('<?xml version="1.0"?><feed></feed>'), false)
  assert.equal(isHtmlDocument('<rss version="2.0"><channel></channel></rss>'), false)
})

test('assertValidYouTubeFeedResponse rejects HTTP errors, empty bodies, and HTML pages', () => {
  assert.throws(() => assertValidYouTubeFeedResponse(false, 429, ''), /YouTube HTTP 429/)
  assert.throws(() => assertValidYouTubeFeedResponse(true, 200, '   '), /empty feed response/)
  assert.throws(
    () => assertValidYouTubeFeedResponse(true, 200, '<!doctype html><html>Consent</html>'),
    /HTML instead of an Atom feed/
  )
  assert.doesNotThrow(() =>
    assertValidYouTubeFeedResponse(true, 200, '<?xml version="1.0"?><feed></feed>')
  )
})

test('hasValidFeedRoot accepts Atom and RSS roots including empty feeds, and rejects invalid roots', () => {
  assert.equal(hasValidFeedRoot({ feed: { title: 'Channel' } }), true)
  assert.equal(hasValidFeedRoot({ rss: { channel: { title: 'Site' } } }), true)
  assert.equal(hasValidFeedRoot({ html: { body: {} } }), false)
  assert.equal(hasValidFeedRoot(null), false)
})
