import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { normalizeSearchText } from '../src/shared/search-text.ts'
import { formatCount, plural, pluralFamily, selectPlural } from '../src/shared/plural.ts'
import { getEffectiveUserName, getGreetingText } from '../src/shared/welcome.ts'
import {
  isYouTubeUrl,
  extractYouTubeVideoId,
  formatYouTubeViews,
  buildYouTubeArticleContent
} from '../src/shared/youtube.ts'
import {
  hasRedditRemovalMarker,
  normalizeFeedUrl,
  parseRedditFeedUrl
} from '../src/shared/reddit.ts'
import {
  mapRedditListing,
  normalizeRedditLink,
  parseFeedXml,
  sanitizeRedditRssItems
} from '../src/main/feed-parse-shared.ts'
import { releaseNotesHighlights } from '../src/renderer/src/lib/releaseNotes.ts'

test('normalizeSearchText matches accented and unaccented spellings', () => {
  assert.equal(normalizeSearchText('Café'), normalizeSearchText('cafe'))
  assert.equal(normalizeSearchText('ÑOÑO'), 'nono')
  assert.equal(normalizeSearchText(null), '')
  assert.equal(normalizeSearchText(undefined), '')
})

test('formatCount replaces every placeholder and plural selects language categories', () => {
  assert.equal(formatCount('{count} of {n}', 3), '3 of 3')
  const family = { one: '{count} item', many: '{count} items', other: '{count} items' }
  assert.equal(selectPlural(family, 1, 'en'), '{count} item')
  assert.equal(plural(family, 1_000_000, 'es'), '1000000 items')
  assert.equal(
    plural({ ...family, many: '{count} elementos' }, 1_000_000, 'es', '1.000.000'),
    '1.000.000 elementos'
  )
  const extracted = pluralFamily(
    { read_one: '1 read', read_other: '{n} reads', other: 'x' },
    'read'
  )
  assert.deepEqual(extracted, { one: '1 read', other: '{n} reads' })
})

test('getEffectiveUserName uses only the configured name and greetings omit empty names', () => {
  assert.equal(getEffectiveUserName('  Carlos  '), 'Carlos')
  assert.equal(getEffectiveUserName(''), '')
  assert.equal(getEffectiveUserName(undefined), '')
  const dict = {
    goodMorning: 'Good morning',
    goodAfternoon: 'Good afternoon',
    goodEvening: 'Good evening'
  }
  assert.equal(getGreetingText('morning', 'Carlos', dict), 'Good morning, Carlos')
  assert.equal(getGreetingText('evening', '', dict), 'Good evening')
})

test('isYouTubeUrl requires an actual YouTube hostname', () => {
  assert.equal(isYouTubeUrl('https://www.youtube.com/@CyberGems'), true)
  assert.equal(isYouTubeUrl('youtube.com/watch?v=dQw4w9WgXcQ'), true)
  assert.equal(isYouTubeUrl('https://youtu.be/dQw4w9WgXcQ'), true)
  assert.equal(isYouTubeUrl('https://notyoutube.com/@channel'), false)
  assert.equal(isYouTubeUrl('https://youtube.com.evil.example/@channel'), false)
  assert.equal(isYouTubeUrl('watch this youtube.com video'), false)
  assert.equal(isYouTubeUrl('ftp://youtube.com/@channel'), false)
})

test('extractYouTubeVideoId requires exact IDs and handles YouTube URL forms', () => {
  assert.equal(extractYouTubeVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ')
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ')
  assert.equal(
    extractYouTubeVideoId('https://www.youtube.com/watch?list=PL1&v=dQw4w9WgXcQ'),
    'dQw4w9WgXcQ'
  )
  assert.equal(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=10'), 'dQw4w9WgXcQ')
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ')
  assert.equal(extractYouTubeVideoId('yt:video:dQw4w9WgXcQ'), 'dQw4w9WgXcQ')
  assert.equal(extractYouTubeVideoId('yt:video:dQw4w9WgXcQextra'), null)
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQextra'), null)
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=short'), null)
  assert.equal(extractYouTubeVideoId('https://notyoutube.com/watch?v=dQw4w9WgXcQ'), null)
})

test('formatYouTubeViews and YouTube article content follow the UI language', () => {
  assert.equal(formatYouTubeViews(1_500_000, 'es'), '1,5M vistas')
  assert.equal(formatYouTubeViews(1_500_000, 'en'), '1.5M views')
  assert.equal(formatYouTubeViews(2_400, 'de'), '2,4K Aufrufe')
  assert.equal(formatYouTubeViews(999, 'fr'), '999 vues')
  assert.equal(formatYouTubeViews(null, 'es'), null)

  const es = buildYouTubeArticleContent({
    videoId: 'dQw4w9WgXcQ',
    title: 'Video',
    description: '',
    views: 1_500_000,
    lang: 'es'
  })
  assert.match(es, /Ver en YouTube/)
  assert.match(es, /Sin descripción disponible\./)
  assert.match(es, /1,5M vistas/)
  assert.doesNotMatch(es, /Watch on YouTube|No description available/)

  const en = buildYouTubeArticleContent({
    videoId: 'dQw4w9WgXcQ',
    title: 'Video',
    description: 'Hello',
    lang: 'en'
  })
  assert.match(en, /Watch on YouTube/)
  assert.doesNotMatch(en, /No description available/)
})

test('parseFeedXml extracts RSS channels and Atom entries with root validation', () => {
  const rss = parseFeedXml(
    `<rss version="2.0"><channel><title>Site</title><description>Desc</description>
      <link>https://example.com</link><item><title>One</title><link>https://example.com/1</link></item>
    </channel></rss>`,
    'Fallback'
  )
  assert.equal(rss.validRoot, true)
  assert.equal(rss.title, 'Site')
  assert.equal(rss.description, 'Desc')
  assert.equal(rss.link, 'https://example.com')
  assert.equal(rss.rawItems.length, 1)

  const atom = parseFeedXml(
    `<feed xmlns="http://www.w3.org/2005/Atom"><title>Channel</title>
      <link rel="alternate" href="https://youtube.com/channel/x"/>
      <entry><title>Video</title><link rel="alternate" href="https://youtu.be/dQw4w9WgXcQ"/></entry>
    </feed>`
  )
  assert.equal(atom.validRoot, true)
  assert.equal(atom.link, 'https://youtube.com/channel/x')
  assert.equal(atom.rawItems.length, 1)

  const invalid = parseFeedXml('<html><body>not a feed</body></html>')
  assert.equal(invalid.validRoot, false)
  assert.equal(invalid.rawItems.length, 0)
})

test('mapRedditListing guards missing permalinks, drops removed posts and keeps fullnames', () => {
  const mapped = mapRedditListing({
    data: {
      children: [
        {
          data: {
            name: 't3_abc',
            id: 'abc',
            title: 'Post',
            url: 'https://example.com/post',
            selftext: 'body',
            created: 100,
            permalink: '/r/test/comments/abc/post'
          }
        },
        { data: { id: 'norl', title: 'No permalink', url: 'https://example.com/only' } },
        { data: { id: 'removed', title: '[removed]', permalink: '/r/test/comments/removed' } },
        { data: { id: 'deleted', title: 'Gone', removed_by_category: 'moderator' } }
      ]
    }
  })
  assert.equal(mapped.length, 2)
  assert.equal(mapped[0].link, 'https://www.reddit.com/r/test/comments/abc/post')
  assert.equal(mapped[0].fullname, 't3_abc')
  assert.equal(mapped[0].createdAt, 100_000)
  assert.equal(mapped[1].link, 'https://example.com/only')
  assert.ok(mapped.every((post) => !post.link.includes('undefined')))
})

test('sanitizeRedditRssItems filters removed entries and normalizes old.reddit links', () => {
  const items = sanitizeRedditRssItems([
    {
      title: 'Kept',
      link: 'http://old.reddit.com/r/test/comments/1/kept',
      content: '<p>hello</p>'
    },
    { title: '[removed]', link: 'https://old.reddit.com/r/test/comments/2/gone' },
    {
      title: 'Removed body',
      link: 'https://www.reddit.com/r/test/comments/3/body',
      content: '[removed]'
    }
  ])
  assert.equal(items.length, 1)
  assert.equal(items[0].link, 'https://www.reddit.com/r/test/comments/1/kept')
  assert.equal(normalizeRedditLink('https://old.reddit.com/r/x'), 'https://www.reddit.com/r/x')
})

test('Reddit URL helpers and removal markers behave consistently', () => {
  assert.deepEqual(parseRedditFeedUrl('https://old.reddit.com/r/CyberGems/top/.rss'), {
    kind: 'subreddit',
    name: 'CyberGems',
    sort: 'top'
  })
  assert.equal(normalizeFeedUrl('r/CyberGems'), 'https://www.reddit.com/r/CyberGems/.rss')
  assert.equal(hasRedditRemovalMarker('[deleted]', ''), true)
  assert.equal(hasRedditRemovalMarker('Normal title', 'real body'), false)
})

test('releaseNotesHighlights recognizes headings in all six shipped languages', () => {
  const pages: Array<[string, string]> = [
    ['en', "### What's new\n- English item"],
    ['es', '### Novedades\n- Spanish item'],
    ['de', '### Was ist neu\n- German item'],
    ['fr', '### Nouveautés\n- French item'],
    ['it', '### Novità\n- Italian item'],
    ['pt', '### Novidades\n- Portuguese item']
  ]
  for (const [language, markdown] of pages) {
    const items = releaseNotesHighlights(markdown, language)
    assert.equal(items.length, 1, language)
    assert.equal(items[0].isSubItem, false)
  }
})

test('preview and worker share the same feed parsing helpers', () => {
  const root = fileURLToPath(new URL('..', import.meta.url))
  const preview = fs.readFileSync(path.join(root, 'src/main/feed-parse.ts'), 'utf8')
  const worker = fs.readFileSync(path.join(root, 'src/main/workers/feed-fetcher.worker.ts'), 'utf8')
  for (const source of [preview, worker]) {
    assert.match(source, /parseFeedXml/)
    assert.match(source, /mapRedditListing/)
    assert.match(source, /sanitizeRedditRssItems/)
  }
  assert.doesNotMatch(worker, /www\.reddit\.com\$\{d\.permalink\}/)
})
