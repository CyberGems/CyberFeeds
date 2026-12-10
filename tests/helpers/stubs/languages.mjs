// Minimal language helpers for renderer store tests. The real module imports
// languages.json, which Node cannot load without an import attribute.
export const DEFAULT_LANGUAGE = 'en'

export function resolveLanguage(code) {
  return typeof code === 'string' && code ? code : DEFAULT_LANGUAGE
}
