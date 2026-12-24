/**
 * Accent tints.
 *
 * The app paints one accent per tint on every face: dark, gray and light.
 * A single value cannot serve both dark/gray and pale backgrounds, because a
 * colour bright enough to read on #0d1117 or #121214 turns into a smudge on a
 * near-white card, so each tint carries a dark face (used on dark and gray)
 * and a light face.
 *
 * The values are not free: each one is set as text on `--bg-0..--bg-3` and used
 * as a fill behind white or near-black labels. `scripts/check-accent.mjs`
 * measures every tint on every surface across dark, gray and light faces and
 * fails below 4.5:1, so a new tint has to be picked with that budget already spent.
 *
 * Shared by the main renderer, the tray menu and the pin tip: no Electron or
 * Node imports allowed.
 */

import { applyBrandVars } from './brand-palettes'

export const TINT_IDS = [
  'cyan',
  'blue',
  'violet',
  'pink',
  'rose',
  'red',
  'coral',
  'amber',
  'green',
  'silver'
] as const

export type TintId = (typeof TINT_IDS)[number]

export interface Tint {
  id: TintId
  /** Painted on the dark face. */
  dark: string
  /** The same hue lifted for the dark face's hover state. */
  darkHover: string
  /** Painted on the pale face, darkened until it clears 4.5:1 there. */
  light: string
  /** The pale face's hover state: the base, one step deeper. */
  lightHover: string
}

export const TINTS: readonly Tint[] = [
  {
    id: 'cyan',
    dark: '#22d3ee',
    darkHover: '#4adbf1',
    light: '#096178',
    lightHover: '#075668'
  },
  {
    id: 'blue',
    dark: '#7db0ff',
    darkHover: '#9ec4ff',
    light: '#004cd6',
    lightHover: '#0041b7'
  },
  {
    id: 'violet',
    dark: '#d096ff',
    darkHover: '#dfb4ff',
    light: '#7d00e5',
    lightHover: '#6c00c7'
  },
  {
    id: 'pink',
    dark: '#ef8fc7',
    darkHover: '#f3aad5',
    light: '#7e2559',
    lightHover: '#671e48'
  },
  {
    id: 'rose',
    dark: '#fdbece',
    darkHover: '#fed7e1',
    light: '#4f1725',
    lightHover: '#37101a'
  },
  {
    id: 'red',
    dark: '#f6918e',
    darkHover: '#f8adaa',
    light: '#630603',
    lightHover: '#460402'
  },
  {
    id: 'coral',
    dark: '#ff9061',
    darkHover: '#ffa680',
    light: '#9b3408',
    lightHover: '#7e2a07'
  },
  {
    id: 'amber',
    dark: '#ffae00',
    darkHover: '#ffbd2e',
    light: '#785200',
    lightHover: '#664500'
  },
  {
    id: 'green',
    dark: '#a8ff3e',
    darkHover: '#b8ff61',
    light: '#376300',
    lightHover: '#2d5200'
  },
  {
    id: 'silver',
    dark: '#d4d4d8',
    darkHover: '#e4e4e7',
    light: '#4b5563',
    lightHover: '#374151'
  }
]

export const DEFAULT_TINT: TintId = 'cyan'

/**
 * Read a stored tint.
 *
 * Profiles written before the tints existed have no value at all, and a
 * profile can be edited by hand, so anything that is not a known id falls back
 * to the default instead of leaving the app without an accent.
 */
// Ids that left the set when it was standardized to ten (SUITE-TINTS.md).
// Stored profiles keep working: each one resolves to the tint that inherited
// its hue.
const LEGACY_TINT_IDS: Record<string, TintId> = {
  orange: 'amber',
  mint: 'green'
}

export function normalizeTintId(value: unknown): TintId {
  const id = typeof value === 'string' ? (LEGACY_TINT_IDS[value] ?? value) : value
  return TINTS.some((tint) => tint.id === id) ? (id as TintId) : DEFAULT_TINT
}

export function getTint(id: unknown): Tint {
  const normalized = normalizeTintId(id)
  return TINTS.find((tint) => tint.id === normalized)!
}

export type AppearanceFace = 'dark' | 'grayscale' | 'light'

export interface TintVars {
  accent: string
  accentHover: string
  accentRgb: string
  accentSubtle: string
  accentGlow: string
}

const rgbTriplet = (hex: string): string => {
  const value = hex.replace('#', '')
  return [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16)).join(', ')
}

/**
 * Preserves the hue of `hex` while darkening RGB channels uniformly just
 * enough to clear WCAG AA (4.5:1) contrast under white text.
 */
export function withReadableWhiteText(hex: string): string {
  const channels = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16))
  for (let step = 100; step >= 0; step--) {
    const rgb = channels.map((channel) => Math.round((channel * step) / 100))
    const linear = rgb.map((channel) => {
      const value = channel / 255
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    })
    const luminance = linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722
    if (1.05 / (luminance + 0.05) >= 4.5) {
      return '#' + rgb.map((channel) => channel.toString(16).padStart(2, '0')).join('')
    }
  }
  return '#000000'
}

/**
 * The five accent variables a face needs, in the form CSS takes them.
 *
 * Gray honors the active tint just like Dark (with `silver` available for pure
 * monochrome chrome).
 */
export function tintVars(id: unknown, face: AppearanceFace): TintVars {
  const tint = getTint(id)
  const accent = face === 'light' ? tint.light : tint.dark
  const accentHover = face === 'light' ? tint.lightHover : tint.darkHover
  const rgb = rgbTriplet(accent)
  return {
    accent,
    accentHover,
    accentRgb: rgb,
    accentSubtle: `rgba(${rgb}, 0.14)`,
    accentGlow: `rgba(${rgb}, 0.32)`
  }
}

/** The face the theme attribute names, with the dark face as the fallback. */
export function faceOf(theme: string | undefined | null): AppearanceFace {
  return theme === 'light' ? 'light' : theme === 'grayscale' ? 'grayscale' : 'dark'
}

/**
 * A document, reduced to the one call these helpers make.
 *
 * Typed structurally so the same function serves the main renderer, the tray
 * menu and the pin tip without pulling the DOM lib into the main process.
 */
export interface TintTarget {
  style: {
    setProperty(name: string, value: string): void
    removeProperty(name: string): void
  }
}

/**
 * Writes the tint to a document, under the variable names it expects.
 *
 * `prefix` selects the family: empty for the main window (`--accent`), `tray`
 * for the menu and `pin` for the tip, whose stylesheets name their own.
 */
export function applyTintVars(
  target: TintTarget,
  tintId: unknown,
  theme: string,
  prefix: string
): void {
  const vars = tintVars(tintId, faceOf(theme))
  const name = (suffix: string): string => (prefix ? `--${prefix}-${suffix}` : `--${suffix}`)
  target.style.setProperty(name('accent'), vars.accent)
  target.style.setProperty(name('accent-hover'), vars.accentHover)
  target.style.setProperty(name('accent-rgb'), vars.accentRgb)
  target.style.setProperty(name('accent-subtle'), vars.accentSubtle)
  target.style.setProperty(name('accent-glow'), vars.accentGlow)
  if (prefix === 'pin') {
    target.style.setProperty('--pin-primary-fill', withReadableWhiteText(vars.accent))
  }
  applyBrandVars(target, tintId, theme)
}
