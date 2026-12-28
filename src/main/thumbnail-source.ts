import { lookupPublicHost } from './safe-fetch'

/**
 * Thumbnail page checks are stricter than the general public-URL guard: page
 * URLs must be named hosts (no literal IP, port, credentials or `.localhost`)
 * because the metadata is scraped from arbitrary article pages.
 */
export function isPublicThumbnailPage(page: URL): boolean {
  const host = page.hostname.replace(/\.$/, '')
  return (
    ['http:', 'https:'].includes(page.protocol) &&
    !page.username &&
    !page.password &&
    !page.port &&
    host.includes('.') &&
    !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) &&
    !host.includes(':') &&
    !host.endsWith('.localhost')
  )
}

// Kept as the thumbnail-facing name so existing call sites and workers keep
// sharing the one vetted lookup implementation.
export const lookupThumbnailHost = lookupPublicHost
