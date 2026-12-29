// Shared translation helpers backed by the real locale catalogs, so shared
// modules can be tested without Node's JSON import attribute requirement.
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DEFAULT_LANGUAGE, LANGUAGE_CODES, normalizeLanguage } from './languages.mjs'

const catalogs = {}
for (const code of LANGUAGE_CODES) {
  const file = fileURLToPath(new URL(`../../../src/shared/locales/${code}.json`, import.meta.url))
  catalogs[code] = JSON.parse(fs.readFileSync(file, 'utf8'))
}

export const translations = catalogs

export function getTranslations(language) {
  const code = normalizeLanguage(language)
  return (code && catalogs[code]) || catalogs[DEFAULT_LANGUAGE]
}
