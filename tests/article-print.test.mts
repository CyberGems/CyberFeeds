import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DOMParser } from 'linkedom'

Object.assign(globalThis, { DOMParser })

const { preparePrintableContent } = await import('../src/renderer/src/lib/article-print.ts')

test('resolves relative links and images and removes unsafe attributes', () => {
  const html = preparePrintableContent(
    '<h2 onclick="alert(1)">Title</h2>' +
      '<p><a href="/story" target="_blank">Read more</a></p>' +
      '<img src="images/pic.png" srcset="images/pic-2x.png 2x" onerror="alert(1)" />' +
      '<script>alert(1)</script>',
    'https://example.com/posts/1',
    'Video'
  )

  assert.match(html, /href="https:\/\/example\.com\/story"/)
  assert.match(html, /src="https:\/\/example\.com\/posts\/images\/pic\.png"/)
  assert.doesNotMatch(html, /onclick|onerror|srcset|target=|<script|alert\(1\)/)
})

test('replaces embedded media with a labelled link', () => {
  const html = preparePrintableContent(
    '<iframe src="https://www.youtube.com/embed/abc123"></iframe>' +
      '<video src="/media/clip.mp4"><source src="/media/other.mp4" /></video>' +
      '<iframe src="javascript:alert(1)"></iframe>',
    'https://example.com/posts/1',
    'Video'
  )

  assert.match(html, /class="pdf-media-link"/)
  assert.match(html, /href="https:\/\/www\.youtube\.com\/watch\?v=abc123"/)
  assert.match(html, /href="https:\/\/example\.com\/media\/clip\.mp4"/)
  assert.match(html, /Video:/)
  assert.doesNotMatch(html, /<iframe|<video|javascript:/)
})

test('drops javascript links and invalid images, keeping their text', () => {
  const html = preparePrintableContent(
    '<p><a href="javascript:alert(1)">Keep this text</a></p>' +
      '<figure><img src="data:image/svg+xml;base64,PHN2Zz4=" /></figure>',
    'https://example.com/posts/1',
    'Video'
  )

  assert.match(html, /Keep this text/)
  assert.doesNotMatch(html, /javascript:|<img|<figure/)
})

test('adds the featured image before the article body', () => {
  const html = preparePrintableContent('<p>Body text</p>', 'https://example.com/posts/1', 'Video', {
    url: '/images/hero.jpg',
    alt: 'Hero image'
  })

  assert.ok(html.startsWith('<figure class="pdf-featured-image"><img '))
  assert.match(html, /src="https:\/\/example\.com\/images\/hero\.jpg"/)
  assert.match(html, /alt="Hero image"/)
  assert.ok(html.endsWith('</figure><p>Body text</p>'))
})

test('drops an invalid featured image without removing the body', () => {
  const html = preparePrintableContent('<p>Body text</p>', 'https://example.com/posts/1', 'Video', {
    url: 'javascript:alert(1)',
    alt: 'Bad image'
  })

  assert.equal(html, '<p>Body text</p>')
})

test('removes hidden lightbox captions and keeps the visible caption', () => {
  const html = preparePrintableContent(
    '<figure><img src="/images/pic.jpg" />' +
      '<div class="pswp-caption-content">Hidden caption</div>' +
      '<figcaption>Visible caption</figcaption></figure>',
    'https://example.com/posts/1',
    'Video'
  )

  assert.match(html, /Visible caption/)
  assert.doesNotMatch(html, /Hidden caption/)
})

test('keeps safe embedded image data URLs', () => {
  const html = preparePrintableContent(
    '<img src="data:image/png;base64,iVBORw0KGgo=" />',
    'https://example.com/posts/1',
    'Video'
  )

  assert.match(html, /src="data:image\/png;base64,iVBORw0KGgo="/)
})
