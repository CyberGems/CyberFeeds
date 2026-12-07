/**
 * Shared HTML feed discovery and response validation helpers.
 * Pure TypeScript with no Electron or Node imports so both main and workers can use it.
 */

/** Return true when the response text looks like an HTML document instead of XML/JSON. */
export function isHtmlDocument(text: string): boolean {
  const start = text.trimStart().toLowerCase()
  return start.startsWith('<!doctype html') || start.startsWith('<html')
}

function extractLinkAttr(tag: string, attrName: string): string | null {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\\x60]+))`, 'i')
  const match = tag.match(re)
  if (!match) return null
  return (match[1] ?? match[2] ?? match[3] ?? '').trim()
}

/**
 * Discover an RSS or Atom alternate `<link>` URL inside an HTML document,
 * handling any attribute order and resolving relative paths against `baseUrl`.
 */
export function discoverFeedUrlFromHtml(html: string, baseUrl: string): string | null {
  if (!html || !baseUrl) return null

  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = match[0]
    const rel = extractLinkAttr(tag, 'rel')
    if (!rel || !/\balternate\b/i.test(rel)) continue

    const type = extractLinkAttr(tag, 'type')?.toLowerCase()
    if (type !== 'application/rss+xml' && type !== 'application/atom+xml') continue

    const rawHref = extractLinkAttr(tag, 'href')
    if (!rawHref) continue

    const decodedHref = rawHref.replace(/&amp;/gi, '&')
    try {
      const resolved = new URL(decodedHref, baseUrl)
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') continue
      return resolved.href
    } catch {
      /* ignore malformed href */
    }
  }

  return null
}

/**
 * Assert that a YouTube feed HTTP response succeeded and returned non-HTML content.
 */
export function assertValidYouTubeFeedResponse(ok: boolean, status: number, text: string): void {
  if (!ok) {
    throw new Error(`YouTube HTTP ${status}`)
  }
  if (!text || !text.trim()) {
    throw new Error('YouTube returned an empty feed response')
  }
  if (isHtmlDocument(text)) {
    throw new Error('YouTube returned HTML instead of an Atom feed')
  }
}

/**
 * Return true when a parsed XML object has a valid Atom `<feed>` or RSS `<rss><channel>` root.
 */
export function hasValidFeedRoot(parsed: unknown): boolean {
  if (!parsed || typeof parsed !== 'object') return false
  const obj = parsed as Record<string, unknown>
  if (obj.feed && typeof obj.feed === 'object') return true
  if (obj.rss && typeof obj.rss === 'object') {
    const rss = obj.rss as Record<string, unknown>
    return Boolean(rss.channel && typeof rss.channel === 'object')
  }
  return false
}
