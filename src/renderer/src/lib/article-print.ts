function resolveUrl(
  value: string | null,
  baseUrl: string,
  options: { allowMailto?: boolean; rejectHash?: boolean } = {}
): string | null {
  if (!value) return null
  const trimmed = value.trim()
  if (options.rejectHash && trimmed.startsWith('#')) return null
  try {
    const url = new URL(trimmed, baseUrl)
    if (
      url.protocol === 'http:' ||
      url.protocol === 'https:' ||
      (options.allowMailto && url.protocol === 'mailto:')
    ) {
      return url.href
    }
  } catch {
    // Relative or malformed URL.
  }
  return null
}

function normalizeVideoUrl(url: string): string {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./, '')
    if (
      (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'm.youtube.com') &&
      parsed.pathname.startsWith('/embed/')
    ) {
      const videoId = parsed.pathname.split('/')[2]
      if (videoId && /^[A-Za-z0-9_-]{6,}$/.test(videoId)) {
        return `https://www.youtube.com/watch?v=${videoId}`
      }
    }
  } catch {
    // Keep the resolved URL when it cannot be parsed again.
  }
  return url
}

function mediaUrl(element: Element, baseUrl: string): string | null {
  const tag = element.tagName.toLowerCase()
  if (tag === 'iframe' || tag === 'embed' || tag === 'audio') {
    const resolved = resolveUrl(element.getAttribute('src'), baseUrl)
    return resolved ? normalizeVideoUrl(resolved) : null
  }
  if (tag === 'video') {
    const direct = resolveUrl(element.getAttribute('src'), baseUrl)
    if (direct) return direct
    for (const source of Array.from(element.querySelectorAll('source'))) {
      const resolved = resolveUrl(source.getAttribute('src'), baseUrl)
      if (resolved) return resolved
    }
    return null
  }
  if (tag === 'object') {
    return resolveUrl(element.getAttribute('data'), baseUrl)
  }
  return null
}

/**
 * Turns the sanitized reader HTML into printable content:
 * - resolves relative links and image sources against the article URL,
 * - removes scripts, forms, inactive media and unsafe attributes,
 * - replaces embedded media with a short link the PDF can show.
 */
export function preparePrintableContent(
  html: string,
  baseUrl: string,
  videoLabel: string,
  featuredImage?: { url: string; alt?: string }
): string {
  if (!html && !featuredImage?.url) return ''
  const doc = new DOMParser().parseFromString(
    `<!doctype html><html><body>${html}</body></html>`,
    'text/html'
  )

  doc
    .querySelectorAll('script, style, link, meta, noscript, form, input, button, textarea, select')
    .forEach((node) => node.remove())

  // Hidden helper text (lightbox captions, screen-reader labels) must not print.
  doc
    .querySelectorAll(
      '[class*="pswp-caption-content"], [class*="screen-reader-text"], [class*="sr-only"], [class*="visually-hidden"]'
    )
    .forEach((node) => node.remove())

  const preservedClasses: Array<{ element: HTMLElement; className: string }> = []

  if (featuredImage?.url) {
    const figure = doc.createElement('figure')
    const image = doc.createElement('img')
    image.setAttribute('src', featuredImage.url)
    image.setAttribute('alt', featuredImage.alt || '')
    figure.appendChild(image)
    doc.body.insertBefore(figure, doc.body.firstChild)
    preservedClasses.push({ element: figure, className: 'pdf-featured-image' })
  }

  // Embedded players cannot play in a PDF; leave a labelled link instead.
  for (const media of Array.from(doc.querySelectorAll('iframe, video, audio, embed, object'))) {
    const url = mediaUrl(media, baseUrl)
    if (!url) {
      media.remove()
      continue
    }
    const placeholder = doc.createElement('p')
    preservedClasses.push({ element: placeholder, className: 'pdf-media-link' })
    const label = doc.createElement('strong')
    label.textContent = `${videoLabel}: `
    placeholder.appendChild(label)
    const link = doc.createElement('a')
    link.setAttribute('href', url)
    link.textContent = url
    placeholder.appendChild(link)
    media.replaceWith(placeholder)
  }

  // Picture sources are not needed once the image has its resolved src.
  doc.querySelectorAll('source, track').forEach((node) => node.remove())

  for (const element of Array.from(doc.body.querySelectorAll('*'))) {
    for (const attr of Array.from(element.attributes)) {
      const name = attr.name.toLowerCase()
      if (
        name.startsWith('on') ||
        name === 'style' ||
        name === 'srcdoc' ||
        name === 'srcset' ||
        name === 'sizes' ||
        name === 'loading' ||
        name === 'id' ||
        name === 'class' ||
        name.startsWith('data-')
      ) {
        element.removeAttribute(attr.name)
      }
    }

    const tag = element.tagName.toLowerCase()
    if (tag === 'a') {
      const href = resolveUrl(element.getAttribute('href'), baseUrl, {
        allowMailto: true,
        rejectHash: true
      })
      if (href) element.setAttribute('href', href)
      else element.removeAttribute('href')
      element.removeAttribute('target')
      continue
    }

    if (tag === 'img') {
      const raw = element.getAttribute('src') || ''
      const resolved = resolveUrl(raw, baseUrl)
      const dataImage = /^data:image\/(?:png|jpe?g|gif|webp);base64,/i.test(raw.trim())
      if (resolved) {
        element.setAttribute('src', resolved)
      } else if (dataImage) {
        element.setAttribute('src', raw.trim())
      } else {
        const figure = element.closest('figure')
        element.remove()
        if (figure && !figure.querySelector('img') && !(figure.textContent || '').trim()) {
          figure.remove()
        }
      }
    }
  }

  // Classes from the feed are removed; only our own elements keep one.
  preservedClasses.forEach(({ element, className }) => element.classList.add(className))

  return doc.body.innerHTML
}
