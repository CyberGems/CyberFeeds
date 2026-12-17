import type { ExportArticlePdfPayload } from '../shared/types'

/** Labels used by the printable article document, resolved from the catalog. */
export interface ArticlePdfLabels {
  source: string
  published: string
  author: string
  page: string
  of: string
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Keeps only links that are safe to embed in the print document. */
export function safeLink(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  try {
    const url = new URL(trimmed)
    if (url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'mailto:') {
      return url.href
    }
  } catch {
    // Relative or malformed URLs are not valid article links.
  }
  return null
}

/** Builds a portable file name for the save dialog. */
export function sanitizePdfFileName(title: string): string {
  const cleaned = title
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[. ]+|[. ]+$/g, '')
    .slice(0, 80)
    .replace(/^[. ]+|[. ]+$/g, '')
  return `${cleaned || 'article'}.pdf`
}

const PAPER_STYLES = `
  @page { size: A4; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff;
    color: #1a1a1a;
    font-family: "Segoe UI", Arial, Helvetica, sans-serif;
    font-size: 11.5pt;
    line-height: 1.65;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .article-header {
    margin-bottom: 18pt;
    padding-bottom: 12pt;
    border-bottom: 1px solid #d4d4d4;
  }
  h1 {
    margin: 0 0 10pt;
    font-size: 21pt;
    line-height: 1.3;
    font-weight: 700;
    color: #111111;
    overflow-wrap: break-word;
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 4pt 10pt;
    margin-bottom: 6pt;
    font-size: 9.5pt;
    color: #555555;
  }
  .meta-feed { font-weight: 600; color: #333333; }
  .meta-label { font-weight: 600; color: #444444; }
  .source {
    margin: 0;
    font-size: 9pt;
    color: #555555;
    overflow-wrap: anywhere;
    word-break: break-word;
  }
  .content { overflow-wrap: break-word; }
  .content p { margin: 0 0 10pt; orphans: 3; widows: 3; }
  .content h1, .content h2, .content h3, .content h4, .content h5, .content h6 {
    margin: 18pt 0 8pt;
    line-height: 1.35;
    font-weight: 650;
    color: #111111;
    break-after: avoid;
  }
  .content h1 { font-size: 17pt; }
  .content h2 { font-size: 15pt; }
  .content h3 { font-size: 13pt; }
  .content h4, .content h5, .content h6 { font-size: 11.5pt; }
  .content a { color: #0b57a4; text-decoration: underline; overflow-wrap: anywhere; }
  .content img {
    display: block;
    max-width: 100%;
    max-height: 210mm;
    height: auto;
    margin: 12pt auto;
    border-radius: 3pt;
    break-inside: avoid;
  }
  .content figure { margin: 12pt 0; break-inside: avoid; }
  .content .pdf-featured-image { margin-top: 0; }
  .content figcaption {
    margin-top: 5pt;
    font-size: 9pt;
    line-height: 1.45;
    color: #666666;
    text-align: center;
  }
  .content blockquote {
    margin: 12pt 0;
    padding: 4pt 0 4pt 12pt;
    border-left: 3px solid #8a8a8a;
    color: #404040;
    break-inside: avoid;
  }
  .content blockquote p:last-child { margin-bottom: 0; }
  .content pre {
    margin: 12pt 0;
    padding: 9pt 12pt;
    background: #f4f4f4;
    border: 1px solid #dddddd;
    border-radius: 3pt;
    font-family: Consolas, "Courier New", monospace;
    font-size: 9pt;
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    break-inside: avoid;
  }
  .content code {
    padding: 1pt 3pt;
    background: #f4f4f4;
    border-radius: 2pt;
    font-family: Consolas, "Courier New", monospace;
    font-size: 9.5pt;
  }
  .content pre code { padding: 0; background: transparent; font-size: inherit; }
  .content ul, .content ol { margin: 0 0 10pt; padding-left: 20pt; }
  .content li { margin-bottom: 4pt; }
  .content hr { border: 0; border-top: 1px solid #d4d4d4; margin: 16pt 0; }
  .content table {
    width: 100%;
    margin: 12pt 0;
    border-collapse: collapse;
    font-size: 9.5pt;
    break-inside: avoid;
  }
  .content th, .content td {
    padding: 5pt 7pt;
    border: 1px solid #cccccc;
    text-align: left;
    vertical-align: top;
    overflow-wrap: anywhere;
  }
  .content th { background: #f4f4f4; font-weight: 600; }
  .pdf-media-link {
    margin: 10pt 0;
    padding: 7pt 10pt;
    background: #f4f4f4;
    border-left: 3px solid #64748b;
    border-radius: 2pt;
    font-size: 9.5pt;
    overflow-wrap: anywhere;
    break-inside: avoid;
  }
`

/** Builds a self-contained, paper-styled HTML document for the hidden print window. */
export function buildPrintableArticleHtml(
  article: ExportArticlePdfPayload,
  labels: ArticlePdfLabels
): string {
  const title = escapeHtml(article.title.trim() || 'CyberFeeds')
  const feedTitle = (article.feedTitle || '').trim()
  const author = (article.author || '').trim()
  const showAuthor = Boolean(author && author.toLowerCase() !== feedTitle.toLowerCase())
  const dateText = escapeHtml(article.dateText || '')
  const link = safeLink(article.link)
  const language = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(article.language)
    ? article.language
    : 'en'

  const meta: string[] = []
  if (feedTitle) meta.push(`<span class="meta-feed">${escapeHtml(feedTitle)}</span>`)
  if (showAuthor) {
    meta.push(
      `<span><span class="meta-label">${escapeHtml(labels.author)}:</span> ${escapeHtml(author)}</span>`
    )
  }
  if (dateText) {
    meta.push(
      `<span><span class="meta-label">${escapeHtml(labels.published)}:</span> ${dateText}</span>`
    )
  }

  const source = link
    ? `<p class="source"><span class="meta-label">${escapeHtml(labels.source)}:</span> <a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>`
    : ''

  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src http: https: data:; style-src 'unsafe-inline'; script-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'">
<title>${title}</title>
<style>${PAPER_STYLES}</style>
</head>
<body>
<article class="article">
<header class="article-header">
<h1>${title}</h1>
${meta.length ? `<div class="meta">${meta.join('')}</div>` : ''}
${source}
</header>
<div class="content">${article.contentHtml}</div>
</article>
</body>
</html>`
}
