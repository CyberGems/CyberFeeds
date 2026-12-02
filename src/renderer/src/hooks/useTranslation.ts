import type { TranslationCatalog } from '@shared/translations'
import { getTranslations } from '@shared/translations'
import { intlLocale, resolveLanguage } from '@shared/languages'
import { useSettingsStore } from '../store/settings.store'

/**
 * Active catalog for the stored language, plus what formatting needs from that
 * language: the bare code and the Intl locale. Rounding every access through
 * here keeps `intlLocale` (dates, numbers) in step with the catalog instead of
 * branching on a language code at each call site.
 */
export function useTranslation(): {
  t: TranslationCatalog
  language: string
  locale: string
} {
  const settings = useSettingsStore((state) => state.settings)
  const language = resolveLanguage(settings.language)
  return { t: getTranslations(language), language, locale: intlLocale(language) }
}
