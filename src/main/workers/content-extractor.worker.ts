// Content Extractor Worker Thread
// Extracts full article content from URLs using linkedom
// Runs off the main thread to avoid blocking IPC

import { parentPort } from 'worker_threads'
import { parseHTML } from 'linkedom'
import https from 'https'
import http from 'http'
import { isPublicThumbnailPage, lookupThumbnailHost } from '../thumbnail-source'
import { isPublicHttpUrl } from '../safe-fetch'
import { isRedditSourceUrl } from '../../shared/reddit'
import { redditImageUrl } from '../reddit-thumbnails'

interface ExtractRequest {
  reqId: string
  url: string
  thumbnailOnly?: boolean
  language?: string
}

interface ExtractResult {
  reqId: string
  html?: string
  thumbnail?: string
  error?: string
}

const TIMEOUT_MS = 12000
const MAX_SIZE = 5 * 1024 * 1024 // 5MB
const MAX_HEAD_SIZE = 256 * 1024

function fetchUrl(
  url: string,
  thumbnailOnly = false,
  redirects = 0
): Promise<{ html: string; url: string }> {
  return new Promise((resolve, reject) => {
    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      reject(new Error('Invalid article URL'))
      return
    }
    if (!isPublicHttpUrl(parsed) || (thumbnailOnly && !isPublicThumbnailPage(parsed))) {
      reject(new Error('Unsupported article URL'))
      return
    }
    const client = parsed.protocol === 'https:' ? https : http
    const req = client.get(
      parsed,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
          'Accept-Encoding': 'identity'
        },
        timeout: TIMEOUT_MS,
        agent: false,
        lookup: lookupThumbnailHost,
        ...(thumbnailOnly ? { signal: AbortSignal.timeout(4500) } : {})
      },
      (res) => {
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          let next: URL | null = null
          try {
            next = new URL(res.headers.location, url)
          } catch {
            next = null
          }
          res.destroy()
          if (
            !next ||
            !isPublicHttpUrl(next) ||
            redirects >= 3 ||
            (thumbnailOnly && !isPublicThumbnailPage(next))
          ) {
            reject(new Error('Unsupported article redirect'))
            return
          }
          fetchUrl(next.href, thumbnailOnly, redirects + 1).then(resolve, reject)
          return
        }
        if (res.statusCode && res.statusCode >= 400) {
          reject(new Error(`HTTP ${res.statusCode}`))
          req.destroy()
          return
        }
        const contentType = res.headers['content-type']
        if (
          thumbnailOnly &&
          contentType &&
          !/^(?:text\/html|application\/xhtml\+xml)\b/i.test(contentType)
        ) {
          resolve({ html: '', url })
          res.destroy()
          return
        }
        const chunks: Buffer[] = []
        let size = 0
        let headTail = ''
        res.on('data', (chunk: Buffer) => {
          if (thumbnailOnly) {
            const headChunk = chunk.subarray(0, MAX_HEAD_SIZE - size)
            chunks.push(headChunk)
            size += headChunk.length
            const boundary = headTail + headChunk.toString('utf-8')
            if (/<\/head\s*>/i.test(boundary) || size >= MAX_HEAD_SIZE) {
              const head = Buffer.concat(chunks, size).toString('utf-8')
              const end = head.search(/<\/head\s*>/i)
              resolve({ html: end < 0 ? head : head.slice(0, end), url })
              res.destroy()
            }
            headTail = boundary.slice(-16)
            return
          }
          size += chunk.length
          if (size > MAX_SIZE) {
            req.destroy()
            reject(new Error('Response too large'))
            return
          }
          chunks.push(chunk)
        })
        res.on('end', () => resolve({ html: Buffer.concat(chunks).toString('utf-8'), url }))
        res.on('error', reject)
      }
    )
    req.on('error', reject)
    req.on('timeout', () => {
      req.destroy()
      reject(new Error('Timeout'))
    })
  })
}

function extractThumbnailFromPage(html: string, url: string): string | undefined {
  const { document } = parseHTML(html)
  for (const selector of [
    'meta[property="og:image:secure_url"]',
    'meta[property="og:image"]',
    'meta[name="twitter:image"], meta[property="twitter:image"]',
    'link[rel="image_src"]'
  ]) {
    for (const node of document.querySelectorAll(selector)) {
      const value = (node.getAttribute('content') ?? node.getAttribute('href'))?.trim()
      const image = value ? URL.parse(value, url) : null
      if (isRedditSourceUrl(url)) {
        const redditImage = redditImageUrl(image?.href)
        if (redditImage) return redditImage
        continue
      }
      if (image?.protocol === 'https:' && !image.username && !image.password) return image.href
    }
  }
  return undefined
}

function scoreCandidate(el: Element): number {
  let score = 0
  const tag = el.tagName?.toLowerCase() || ''
  if (tag === 'article') score += 30
  if (tag === 'main') score += 25
  if (tag === 'section') score += 10

  const cls = (el.className || '').toLowerCase()
  const id = (el.id || '').toLowerCase()
  const combined = `${cls} ${id}`

  if (/article|post|content|entry|story|body/.test(combined)) score += 20
  if (/sidebar|nav|menu|footer|header|ad|banner|comment/.test(combined)) score -= 30

  const pCount = el.querySelectorAll('p').length
  score += Math.min(pCount * 3, 30)
  score += Math.min((el.textContent?.length || 0) / 100, 20)
  const mediaCount = el.querySelectorAll('video, iframe, img').length
  score += Math.min(mediaCount * 4, 16)

  return score
}

const ALLOWED_IFRAME_DOMAINS = [
  'youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'rumble.com',
  'vimeo.com',
  'dailymotion.com',
  'player.twitch.tv',
  'bitchute.com',
  'odysee.com',
  'soundcloud.com',
  'spotify.com',
  'jwplayer.com',
  'jwplatform.com'
]

function extractArticle(html: string, baseUrl: string): string {
  const { document } = parseHTML(html)

  // Detect JWPlayer configs & embed containers before noise removal
  try {
    const jwMatch =
      html.match(
        /"(?:floating_player_playlist_id|player_playlist_id|media_id|playlist_id)"\s*:\s*"([a-zA-Z0-9]{8})"/i
      ) ||
      html.match(/cdn\.jwplayer\.com\/(?:v2\/playlists|players|manifests)\/([a-zA-Z0-9]{8})/i) ||
      html.match(/content\.jwplatform\.com\/(?:players|videos|manifests)\/([a-zA-Z0-9]{8})/i)

    const jwId = jwMatch ? jwMatch[1] : null

    document
      .querySelectorAll(
        '.jwplayer, #jwplayer--floatingVideo, [class*="jwPlayer"], [class*="jwplayer"]'
      )
      .forEach((el: Element) => {
        const mediaId =
          el.getAttribute('data-media-id') || el.getAttribute('data-playlist-id') || jwId
        if (mediaId) {
          const iframe = document.createElement('iframe')
          iframe.className = 'reader-embed-player reader-jwplayer-player'
          iframe.setAttribute('src', `https://cdn.jwplayer.com/players/${mediaId}.html`)
          iframe.setAttribute('frameborder', '0')
          iframe.setAttribute('allowfullscreen', '')
          iframe.setAttribute('loading', 'lazy')
          el.replaceWith(iframe)
        }
      })
  } catch {
    /* ignore */
  }

  // Remove noise (preserve containers holding valid media/iframes)
  const noise = [
    'script',
    'style',
    'noscript',
    'nav',
    'header',
    'footer',
    'aside',
    '[role="navigation"]',
    '[role="banner"]',
    '[role="complementary"]'
  ]
  noise.forEach((sel) => {
    try {
      document.querySelectorAll(sel).forEach((el: Element) => {
        if (el.querySelector('iframe, video, audio, .reader-embed-player')) {
          return
        }
        el.remove()
      })
    } catch {
      /* ignore */
    }
  })

  // Filter iframes: preserve legitimate video and audio embeds, remove ad/tracking iframes
  try {
    document.querySelectorAll('iframe').forEach((iframe: Element) => {
      let rawSrc = (iframe.getAttribute('src') || iframe.getAttribute('data-src') || '').trim()
      if (rawSrc.startsWith('//')) {
        rawSrc = `https:${rawSrc}`
        iframe.setAttribute('src', rawSrc)
      }
      const isAllowed = ALLOWED_IFRAME_DOMAINS.some((domain) =>
        rawSrc.toLowerCase().includes(domain)
      )
      if (!isAllowed) {
        iframe.remove()
      } else {
        if (!iframe.getAttribute('src') && iframe.getAttribute('data-src')) {
          iframe.setAttribute('src', rawSrc)
        }
        if (rawSrc.includes('youtube.com') || rawSrc.includes('youtube-nocookie.com')) {
          if (!iframe.getAttribute('allow')) {
            iframe.setAttribute(
              'allow',
              'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'
            )
          }
          if (!iframe.getAttribute('referrerpolicy')) {
            iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin')
          }
          iframe.setAttribute('allowfullscreen', '')
        } else if (rawSrc.includes('jwplayer.com') || rawSrc.includes('jwplatform.com')) {
          iframe.setAttribute('allowfullscreen', '')
        }
      }
    })
  } catch {
    /* ignore */
  }

  // Find best candidate
  const candidates = [
    ...document.querySelectorAll(
      'article, main, [role="main"], .post, .article, .content, .entry, section, div'
    )
  ]
  let best: Element | null = null
  let bestScore = -Infinity

  for (const el of candidates) {
    const score = scoreCandidate(el)
    if (score > bestScore) {
      bestScore = score
      best = el
    }
  }

  const content = best || document.body
  if (!content) return ''

  // Remove page chrome that lives inside the chosen container on some sites:
  // reading controls, author cards, comment widgets, navigation and related lists.
  const contentNoise = [
    '[class*="text-settings"]',
    '[class*="reading-settings"]',
    '[class*="author-mini-bio"]',
    '[class*="author-bio"]',
    '[class*="about-author"]',
    '[class*="story-tools"]',
    '[class*="post-navigation"]',
    '[class*="comments-container"]',
    '[class*="comments-wrapper"]',
    '[class*="xf_thread"]',
    '[id="comments"]',
    '[class*="most-read"]',
    '[class*="related-posts"]',
    '[class*="related-articles"]',
    '[class*="related-stories"]',
    '[class*="newsletter"]',
    '[class*="ad-wrapper"]',
    '[class*="advert"]',
    '[class*="social-share"]',
    '[class*="share-tools"]',
    '[class*="pswp-caption-content"]',
    '[class*="screen-reader-text"]',
    '[class*="sr-only"]',
    '[class*="visually-hidden"]',
    '[hidden]',
    '[aria-hidden="true"]'
  ]
  contentNoise.forEach((sel) => {
    try {
      content.querySelectorAll(sel).forEach((el: Element) => el.remove())
    } catch {
      /* ignore */
    }
  })

  // Normalize image src attributes
  const origin = new URL(baseUrl).origin
  content.querySelectorAll('img').forEach((img: Element) => {
    const src =
      img.getAttribute('data-src') ||
      img.getAttribute('data-lazy-src') ||
      img.getAttribute('data-original') ||
      img.getAttribute('src')
    if (src) {
      try {
        const abs = new URL(src, baseUrl).href
        img.setAttribute('src', abs)
      } catch {
        img.setAttribute('src', `${origin}${src}`)
      }
    }
    img.removeAttribute('width')
    img.removeAttribute('height')
    img.removeAttribute('data-src')
    img.removeAttribute('data-lazy-src')
    img.removeAttribute('data-original')
    img.removeAttribute('loading')
  })

  // Normalize links
  content.querySelectorAll('a').forEach((a: Element) => {
    const href = a.getAttribute('href')
    if (href && !href.startsWith('http')) {
      try {
        a.setAttribute('href', new URL(href, baseUrl).href)
      } catch {
        /* ignore */
      }
    }
  })

  return content.innerHTML || ''
}

import {
  isYouTubeUrl,
  extractYouTubeVideoId,
  buildYouTubeArticleContent
} from '../../shared/youtube'

parentPort!.on('message', async (req: ExtractRequest) => {
  try {
    if (req.thumbnailOnly) {
      const { html, url } = await fetchUrl(req.url, true)
      const thumbnail = extractThumbnailFromPage(html, url)
      parentPort!.postMessage({ reqId: req.reqId, thumbnail } satisfies ExtractResult)
      return
    }

    if (isYouTubeUrl(req.url)) {
      const videoId = extractYouTubeVideoId(req.url)
      if (videoId) {
        let title = 'YouTube Video'
        let author = ''
        try {
          const oembedRes = await fetch(
            `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`
          )
          if (oembedRes.ok) {
            const data = (await oembedRes.json()) as any
            title = data.title || title
            author = data.author_name || author
          }
        } catch {
          /* ignore */
        }

        let description = ''
        try {
          const { html } = await fetchUrl(`https://www.youtube.com/watch?v=${videoId}`)
          const descMatch =
            html.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i) ||
            html.match(/<meta\s+property=["']og:description["']\s+content=["']([^"']*)["']/i)
          if (descMatch && descMatch[1]) {
            description = descMatch[1]
          }
        } catch {
          /* ignore */
        }

        const extracted = buildYouTubeArticleContent({
          videoId,
          title,
          description,
          author,
          lang: req.language
        })
        parentPort!.postMessage({ reqId: req.reqId, html: extracted } as ExtractResult)
        return
      }
    }

    const { html, url } = await fetchUrl(req.url)
    const extracted = extractArticle(html, url)
    parentPort!.postMessage({ reqId: req.reqId, html: extracted } as ExtractResult)
  } catch (err) {
    parentPort!.postMessage({ reqId: req.reqId, error: String(err) } as ExtractResult)
  }
})
