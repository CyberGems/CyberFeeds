/**
 * Media hosts the reader may embed as an iframe.
 *
 * Article HTML comes from arbitrary feeds, so an iframe's src cannot be
 * trusted: a relative URL would resolve against the renderer origin and an
 * arbitrary host would render remote content (or a phishing page) inside the
 * app. Only these known player hosts are kept; every other iframe is dropped.
 */
const EMBED_HOSTS = [
  'youtube.com',
  'youtube-nocookie.com',
  'vimeo.com',
  'rumble.com',
  'dailymotion.com',
  'twitch.tv',
  'bitchute.com',
  'streamable.com',
  'tiktok.com',
  'jwplayer.com',
  'jwplatform.com'
]

export function isAllowedEmbedUrl(src: string): boolean {
  let url: URL
  try {
    url = new URL(src)
  } catch {
    // Relative or malformed URLs are never an embed from a known player.
    return false
  }
  if (url.protocol !== 'https:') return false
  const host = url.hostname.toLowerCase()
  return EMBED_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`))
}
