import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildPrintableArticleHtml,
  escapeHtml,
  safeLink,
  sanitizePdfFileName
} from '../src/main/article-pdf-document.ts'

const labels = {
  source: 'Source',
  published: 'Published',
  author: 'Author',
  page: 'Page',
  of: 'of'
}

const article = {
  title: 'A <normal> article',
  link: 'https://example.com/posts/1?x=1&y=2',
  feedTitle: 'Example & Co',
  author: 'Jane <Doe>',
  dateText: 'Mon, Jan 5, 2026',
  contentHtml: '<p>Readable body</p>',
  language: 'en'
}

test('escapes text and attribute values', () => {
  assert.equal(
    escapeHtml(`<a href="x" title='y'>&</a>`),
    '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;'
  )
})

test('rejects unsafe article links', () => {
  assert.equal(safeLink('javascript:alert(1)'), null)
  assert.equal(safeLink('data:text/html,<p>x</p>'), null)
  assert.equal(safeLink('/relative'), null)
  assert.equal(safeLink('https://example.com/a b'), 'https://example.com/a%20b')
  assert.equal(safeLink('mailto:reader@example.com'), 'mailto:reader@example.com')
})

test('builds a portable PDF file name', () => {
  assert.equal(sanitizePdfFileName('Hello: World?'), 'Hello World.pdf')
  assert.equal(sanitizePdfFileName('  ..trailing dots...  '), 'trailing dots.pdf')
  assert.equal(sanitizePdfFileName('<><><>'), 'article.pdf')
  assert.ok(sanitizePdfFileName('a'.repeat(200)).length <= 84)
})

test('builds a self-contained paper document with escaped metadata', () => {
  const html = buildPrintableArticleHtml(article, labels)

  assert.match(html, /^<!doctype html>/)
  assert.match(html, /<html lang="en">/)
  assert.match(html, /Content-Security-Policy/)
  assert.match(html, /script-src 'none'/)
  assert.match(html, /img-src http: https: data:/)
  assert.match(html, /@page \{ size: A4; \}/)
  assert.match(html, /background: #ffffff/)
  assert.match(html, /<title>A &lt;normal&gt; article<\/title>/)
  assert.match(html, /<h1>A &lt;normal&gt; article<\/h1>/)
  assert.match(html, /Example &amp; Co/)
  assert.match(html, /Jane &lt;Doe&gt;/)
  assert.match(html, /Published:/)
  assert.match(html, /href="https:\/\/example\.com\/posts\/1\?x=1&amp;y=2"/)
  assert.match(html, /<p>Readable body<\/p>/)
  assert.doesNotMatch(html, /<script>alert/)
  assert.doesNotMatch(html, /app-toolbar|viewer-toolbar/)
})

test('omits unsafe source links and duplicate authors', () => {
  const html = buildPrintableArticleHtml(
    {
      ...article,
      title: 'Unsafe link',
      link: 'javascript:alert(1)',
      author: ' example & co '
    },
    labels
  )

  assert.doesNotMatch(html, /class="source"/)
  assert.doesNotMatch(html, /Author:/)
  assert.doesNotMatch(html, /javascript:/)
})

test('uses a safe fallback language tag', () => {
  const html = buildPrintableArticleHtml({ ...article, language: '"><script>' }, labels)
  assert.match(html, /<html lang="en">/)
})
