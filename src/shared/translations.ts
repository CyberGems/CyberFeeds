import de from './locales/de.json'
import en from './locales/en.json'
import es from './locales/es.json'
import fr from './locales/fr.json'
import it from './locales/it.json'
import pt from './locales/pt.json'
import { DEFAULT_LANGUAGE, LANGUAGE_CODES, normalizeLanguage } from './languages'

/**
 * Catalogs keyed by language code.
 *
 * `en` is the reference catalog: its shape types the rest, and a key that only
 * exists in a translation is legitimate when it is an extra plural form the
 * target language grammar needs. The shipped code list comes from
 * `languages.json`, and the i18n guard fails when these bundled imports drift
 * from that registry; adding a language updates the registry, this map and the
 * new locale file together.
 */
const CATALOGS: Record<string, typeof en> = { de, en, es, fr, it, pt }

export type TranslationCatalog = typeof en

export const translations: Record<string, TranslationCatalog> = Object.fromEntries(
  LANGUAGE_CODES.map((code) => [code, CATALOGS[code]])
) as Record<string, TranslationCatalog>

/** Catalog for a stored language code, falling back to the reference language. */
export function getTranslations(language?: string | null): TranslationCatalog {
  const code = normalizeLanguage(language)
  const catalog = code ? translations[code] : undefined
  return catalog || translations[DEFAULT_LANGUAGE]
}
