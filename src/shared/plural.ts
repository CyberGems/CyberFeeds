import { resolveLanguage } from './languages'

/**
 * A counted family from the catalog.
 *
 * i18next and the suite guards resolve `key_<category>`, where the categories
 * come from `Intl.PluralRules` for the active language, never from English.
 * English and German need `one` and `other`; Spanish, French, Italian and
 * Portuguese add `many` at a million. A language with more categories (Russian,
 * Arabic) only needs its extra forms in its own catalog, because the fallback
 * here walks the categories that language can actually select.
 */
export type PluralFamily = Partial<Record<Intl.LDMLPluralRule, string>>

/**
 * Pick the form for `count` in `language`.
 *
 * Falls back from the selected category to `other`, then to `one`, then to any
 * available form, so a partially translated family still renders something
 * rather than an empty label.
 */
export function selectPlural(family: PluralFamily, count: number, language?: string): string {
  const category = new Intl.PluralRules(resolveLanguage(language)).select(count)
  return family[category] ?? family.other ?? family.one ?? Object.values(family)[0] ?? ''
}

/**
 * Replace the numeric placeholders a plural form may carry.
 *
 * Counted forms use `{count}` or `{n}` depending on the surface, and some forms
 * (a bare adjective such as "pending") carry no placeholder at all.
 */
export function formatCount(form: string, count: number, display?: string): string {
  const value = display ?? String(count)
  return form.replaceAll('{count}', value).replaceAll('{n}', value)
}

/**
 * Select and interpolate in one step, the shape most call sites want.
 *
 * `display` overrides how the number is written, for surfaces that group
 * thousands with `Intl.NumberFormat`; the category still comes from `count`, so
 * "1.000.000" is treated as the million it is rather than as a plural of 1.
 */
export function plural(
  family: PluralFamily,
  count: number,
  language?: string,
  display?: string
): string {
  return formatCount(selectPlural(family, count, language), count, display)
}

/**
 * Read a `<prefix>_<category>` family out of a catalog namespace.
 *
 * The catalog stores families as flat keys (`readCount_one`, `readCount_other`),
 * so a call site that has the namespace needs this to reach `selectPlural`.
 */
export function pluralFamily(namespace: object, prefix: string): PluralFamily {
  const family: PluralFamily = {}
  const pattern = new RegExp(`^${prefix}_(zero|one|two|few|many|other)$`)
  for (const [key, value] of Object.entries(namespace)) {
    const match = pattern.exec(key)
    if (match && typeof value === 'string') {
      family[match[1] as Intl.LDMLPluralRule] = value
    }
  }
  return family
}
