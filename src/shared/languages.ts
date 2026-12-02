import registry from './languages.json'

/**
 * Single source of truth for the languages the UI can render.
 *
 * `languages.json` is read by three runtimes: this module (typed, for the
 * renderer, preload and main process), Node scripts (the i18n and installer
 * guards) and the NSIS installer through `electron-builder.yml`. Adding a
 * language is one entry there plus its locale file, so the app and every guard
 * agree by construction.
 *
 * `code` is the bare ISO 639-1 code used as the locale file name and the stored
 * setting value. `intlLocale` drives Intl date and number formatting, `htmlLang`
 * is what the document declares, and `nsisLanguage` is the name electron-builder
 * expects in `installerLanguages`.
 */
export interface LanguageEntry {
  code: string
  nativeName: string
  htmlLang: string
  intlLocale: string
  nsisLanguage: string
}

interface Registry {
  defaultLanguage: string
  languages: LanguageEntry[]
}

const registryData = registry as Registry

/** Language used when the setting is missing, unknown or unsupported. */
export const DEFAULT_LANGUAGE = registryData.defaultLanguage

export const LANGUAGES: readonly LanguageEntry[] = registryData.languages

/**
 * Shipped codes, in menu order.
 *
 * The registry widens these to `string` because JSON imports carry no literal
 * types. That is deliberate: a hand-written `'en' | 'es' | ...` union would be a
 * second list of codes to keep in sync. Runtime validation (`isSupportedLanguage`)
 * and the `i18n:check` guard, which requires a catalog per registered code, are
 * what actually enforce the set.
 */
export const LANGUAGE_CODES: readonly string[] = LANGUAGES.map((language) => language.code)

/** Bare lowercase language subtag, with the region dropped ("es-419" -> "es"). */
export function baseCode(value?: string | null): string {
  if (typeof value !== 'string') return ''
  return value.trim().toLowerCase().split(/[-_]/)[0]
}

/** True when `value` names a language the UI ships translations for. */
export function isSupportedLanguage(value?: string | null): boolean {
  return LANGUAGE_CODES.includes(baseCode(value))
}

/** Shipped bare code for `value`, or '' when it is not one of ours. */
export function normalizeLanguage(value?: string | null): string {
  const base = baseCode(value)
  return LANGUAGE_CODES.includes(base) ? base : ''
}

/**
 * Resolve a stored setting into a shipped bare code.
 * `systemLanguage` is the last resort, then the default language.
 */
export function resolveLanguage(value?: string | null, systemLanguage?: string | null): string {
  return normalizeLanguage(value) || normalizeLanguage(systemLanguage) || DEFAULT_LANGUAGE
}

/** Entry for a code, or the default entry when the code is unknown. */
export function languageInfo(value?: string | null): LanguageEntry {
  return (
    LANGUAGES.find((language) => language.code === normalizeLanguage(value)) ||
    LANGUAGES.find((language) => language.code === DEFAULT_LANGUAGE) ||
    LANGUAGES[0]
  )
}

/** Intl locale for a stored code, never empty. */
export function intlLocale(value?: string | null): string {
  return languageInfo(value).intlLocale
}

/** BCP 47 tag for the document, never empty. */
export function htmlLang(value?: string | null): string {
  return languageInfo(value).htmlLang
}

/** Settings menu entries: the code and the name the language calls itself. */
export const LANGUAGE_OPTIONS: readonly { value: string; label: string }[] = LANGUAGES.map(
  (language) => ({ value: language.code, label: language.nativeName })
)

/**
 * A shipped language other than `value`, never equal to it.
 *
 * Machine translation takes a source and a target; when the service returns the
 * text unchanged it means the guess was wrong, so the retry needs a different
 * language. Preferring the default language keeps that retry predictable, and
 * the fallback keeps it correct even when `value` is already the default.
 */
export function alternateLanguage(value?: string | null): string {
  const current = resolveLanguage(value)
  if (current !== DEFAULT_LANGUAGE) return DEFAULT_LANGUAGE
  return LANGUAGE_CODES.find((code) => code !== current) || DEFAULT_LANGUAGE
}
