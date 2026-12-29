// Shared language helpers backed by the real registry so tests see the same
// codes, names and Intl locales the app ships without importing JSON directly.
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const registry = JSON.parse(
  fs.readFileSync(
    fileURLToPath(new URL('../../../src/shared/languages.json', import.meta.url)),
    'utf8'
  )
)

export const DEFAULT_LANGUAGE = registry.defaultLanguage
export const LANGUAGES = registry.languages
export const LANGUAGE_CODES = LANGUAGES.map((language) => language.code)

export function baseCode(value) {
  if (typeof value !== 'string') return ''
  return value.trim().toLowerCase().split(/[-_]/)[0]
}

export function isSupportedLanguage(value) {
  return LANGUAGE_CODES.includes(baseCode(value))
}

export function normalizeLanguage(value) {
  const base = baseCode(value)
  return LANGUAGE_CODES.includes(base) ? base : ''
}

export function resolveLanguage(value, systemLanguage) {
  return normalizeLanguage(value) || normalizeLanguage(systemLanguage) || DEFAULT_LANGUAGE
}

export function languageInfo(value) {
  return (
    LANGUAGES.find((language) => language.code === normalizeLanguage(value)) ||
    LANGUAGES.find((language) => language.code === DEFAULT_LANGUAGE) ||
    LANGUAGES[0]
  )
}

export function intlLocale(value) {
  return languageInfo(value).intlLocale
}

export function htmlLang(value) {
  return languageInfo(value).htmlLang
}

export const LANGUAGE_OPTIONS = LANGUAGES.map((language) => ({
  value: language.code,
  label: language.nativeName
}))

export function alternateLanguage(value) {
  const current = resolveLanguage(value)
  if (current !== DEFAULT_LANGUAGE) return DEFAULT_LANGUAGE
  return LANGUAGE_CODES.find((code) => code !== current) || DEFAULT_LANGUAGE
}
