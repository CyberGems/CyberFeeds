import { DEFAULT_LANGUAGE, languageInfo } from '@shared/languages'

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
export interface ChangelogItem {
  text: string
  isSubItem: boolean
}

/**
 * Release notes are authored per release, not per catalog: the template keeps
 * the English body at the top and each translated mirror inside a `<details>`
 * block whose summary names the language. Pick the mirror that names the active
 * language, using the registry so a new language needs no edit here; English is
 * what remains once the details blocks are removed.
 */
export function extractReleaseSection(markdown: string, language: string): string {
  if (!markdown) return ''
  const info = languageInfo(language)
  if (info.code !== DEFAULT_LANGUAGE) {
    const names = [info.nativeName, info.nsisLanguage].map(escapeRegExp).join('|')
    const summaryMatch = markdown.match(
      new RegExp(
        `<details>[\\s\\S]*?<summary>[\\s\\S]*?(?:${names})[\\s\\S]*?<\\/summary>([\\s\\S]*?)<\\/details>`,
        'i'
      )
    )
    if (summaryMatch?.[1]?.trim()) return summaryMatch[1].trim()
    const anyDetails = markdown.match(
      /<details>[\s\S]*?<summary>[\s\S]*?<\/summary>([\s\S]*?)<\/details>/i
    )
    if (anyDetails?.[1]?.trim()) return anyDetails[1].trim()
  }
  return markdown.replace(/<details>[\s\S]*?<\/details>/gi, '').trim()
}

export function normalizeReleaseContent(content: string): string {
  return content
    .replace(/<h[1-6][^>]*>(.*?)<\/h[1-6]>/gi, '\n### $1\n')
    .replace(/<li[^>]*>(.*?)<\/li>/gi, '\n- $1\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
}

function cleanItemText(raw: string): string {
  return raw
    .replace(/^[-*]\s+/, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // [text](url) -> text
    .replace(/\*\*([^*]+)\*\*/g, '$1') // strip bold
    .replace(/\*([^*]+)\*/g, '$1') // strip italics
    .replace(/`([^`]+)`/g, '$1') // strip code wrappers
    .replace(/~~([^~]+)~~/g, '$1') // strip strikethrough
    .replace(/:\s*$/, '') // strip trailing colons
    .replace(/\s+/g, ' ')
    .trim()
}

export function releaseNotesHighlights(
  markdown?: string,
  language: string = 'en'
): ChangelogItem[] {
  if (!markdown) return []
  const scoped = extractReleaseSection(markdown, language)
  const normalized = normalizeReleaseContent(scoped)
  const lines = normalized.split(/\r?\n/)

  const items: ChangelogItem[] = []
  let inHighlightsSection = false

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i]
    const line = rawLine.trim()
    if (!line) continue

    // Stop if we reach technical / checksums / download sections
    if (
      /^###?\s.*(?:downloads|packages|virustotal|assets|descargas|instrucciones|checksums)/i.test(
        line
      )
    ) {
      if (inHighlightsSection) break
      continue
    }

    // The Before you install block is release-page furniture: the updater is
    // automatic, so the peek never includes SmartScreen guidance.
    if (/^###?\s.*(?:before you install|antes de instalar)/i.test(line)) {
      inHighlightsSection = false
      continue
    }

    // Match section headers in every shipped language, plus the English
    // release-template wording.
    if (
      /^###?\s.*(?:highlights|features|novedades|what's new|cambios|destacadas|changelog|was ist neu|neuigkeiten|nouveaut|novit[aà]|novidades)/i.test(
        line
      )
    ) {
      inHighlightsSection = true
      continue
    }

    if (inHighlightsSection && (line.startsWith('- ') || line.startsWith('* '))) {
      const isSubItem = /^\s+[-*]\s+/.test(rawLine)
      const text = cleanItemText(line.replace(/^[-*]\s+/, ''))
      if (
        text &&
        !text.toLowerCase().includes('recommended installer') &&
        !text.toLowerCase().includes('setup installer')
      ) {
        items.push({ text, isSubItem })
      }
    }
  }

  // Fallback 1: if no highlights section was matched, extract any top-level bullets
  if (items.length === 0) {
    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i]
      const line = rawLine.trim()
      if (line.startsWith('- ') || line.startsWith('* ')) {
        const isSubItem = /^\s+[-*]\s+/.test(rawLine)
        const text = cleanItemText(line.replace(/^[-*]\s+/, ''))
        if (
          text &&
          !text.toLowerCase().includes('recommended installer') &&
          !text.toLowerCase().includes('setup installer') &&
          !text.toLowerCase().includes('virustotal') &&
          !/(?:not code-signed|no está firmada)/i.test(text)
        ) {
          items.push({ text, isSubItem })
        }
      }
    }
  }

  // Fallback 2: if no bullets exist, use the descriptive sentences
  if (items.length === 0) {
    for (const raw of lines) {
      const line = raw.trim()
      if (line && !line.startsWith('#') && !line.startsWith('---') && !line.startsWith('|')) {
        const text = cleanItemText(line)
        if (text.length > 15 && !/(?:not code-signed|no está firmada)/i.test(text)) {
          items.push({ text, isSubItem: false })
        }
      }
    }
  }

  return items
}
