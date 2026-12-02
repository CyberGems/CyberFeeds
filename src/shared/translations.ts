import de from './locales/de.json'
import en from './locales/en.json'
import es from './locales/es.json'
import fr from './locales/fr.json'
import it from './locales/it.json'
import pt from './locales/pt.json'
import { DEFAULT_LANGUAGE, LANGUAGE_CODES } from './languages'

/**
 * Catalogs keyed by language code.
 *
 * `en` is the reference catalog: its shape types the rest, and a key that only
 * exists in a translation is legitimate when it is an extra plural form the
 * target language grammar needs. The shipped code list comes from
 * `languages.json`; this file only maps each code to its bundled JSON, so adding
 * a language never means editing this map, only the registry and the new file.
 */
const CATALOGS: Record<string, typeof en> = { de, en, es, fr, it, pt }

export type TranslationCatalog = typeof en

export const translations: Record<string, TranslationCatalog> = Object.fromEntries(
  LANGUAGE_CODES.map((code) => [code, CATALOGS[code]])
) as Record<string, TranslationCatalog>

/** Catalog for a stored language code, falling back to the reference language. */
export function getTranslations(language?: string | null): TranslationCatalog {
  const catalog = language ? translations[language] : undefined
  return catalog || translations[DEFAULT_LANGUAGE]
}
