import data from './themes.json'

export type ThemeId = 'dark' | 'grayscale' | 'light'

interface ThemeRegistry {
  defaultTheme: string
  themes: string[]
}

const registry = data as ThemeRegistry

/** Single source for the appearance faces, shared by the UI, scripts and tests. */
export const THEME_IDS: readonly ThemeId[] = registry.themes as readonly ThemeId[]

export const DEFAULT_THEME: ThemeId = THEME_IDS.includes(registry.defaultTheme as ThemeId)
  ? (registry.defaultTheme as ThemeId)
  : THEME_IDS[0]

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && THEME_IDS.includes(value as ThemeId)
}

export function normalizeTheme(value: unknown): ThemeId {
  return isThemeId(value) ? value : DEFAULT_THEME
}
