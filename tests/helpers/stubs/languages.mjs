// Minimal language helpers for renderer tests. The real module imports
// languages.json, which Node cannot load without an import attribute.
export const DEFAULT_LANGUAGE = 'en'

export function resolveLanguage(code) {
  return typeof code === 'string' && code ? code : DEFAULT_LANGUAGE
}

export function intlLocale(code) {
  return resolveLanguage(code)
}

export function htmlLang(code) {
  return resolveLanguage(code)
}
