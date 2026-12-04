/**
 * Accent tints.
 *
 * The app paints one accent per tint on every face: the dark, the already-dark
 * gray and the pale one. A single value cannot serve all three, because a
 * colour bright enough to read on #0d1117 turns into a smudge on a near-white
 * card, so each tint carries one value per face.
 *
 * The values are not free: each one is set as text on `--bg-0..--bg-3` and used
 * as a fill behind white or near-black labels. `scripts/check-accent.mjs`
 * measures every tint on every surface in both faces and fails below 4.5:1, so
 * a new tint has to be picked with that budget already spent.
 *
 * Shared by the main renderer, the tray menu and the pin tip: no Electron or
 * Node imports allowed.
 */

export const TINT_IDS = [
  'cyan',
  'pink',
  'green',
  'orange',
  'violet',
  'blue',
  'red',
  'mint'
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
    id: 'pink',
    dark: '#ff6a9f',
    darkHover: '#ff8db5',
    light: '#b2003f',
    lightHover: '#9c0037'
  },
  {
    id: 'green',
    dark: '#a8ff3e',
    darkHover: '#b8ff61',
    light: '#376300',
    lightHover: '#2d5200'
  },
  {
    id: 'orange',
    dark: '#ffae00',
    darkHover: '#ffbd2e',
    light: '#785200',
    lightHover: '#664500'
  },
  {
    id: 'violet',
    dark: '#c47eff',
    darkHover: '#d3a0ff',
    light: '#7d00e5',
    lightHover: '#6c00c7'
  },
  {
    id: 'blue',
    dark: '#679dff',
    darkHover: '#8ab5ff',
    light: '#004cd6',
    lightHover: '#0041b7'
  },
  {
    id: 'red',
    dark: '#ff6e7c',
    darkHover: '#ff909b',
    light: '#b50011',
    lightHover: '#9d000f'
  },
  {
    id: 'mint',
    dark: '#45e0c0',
    darkHover: '#66e6cb',
    light: '#116553',
    lightHover: '#0d5445'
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
export function normalizeTintId(value: unknown): TintId {
  return TINTS.some((tint) => tint.id === value) ? (value as TintId) : DEFAULT_TINT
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
 * The five accent variables a face needs, in the form CSS takes them.
 *
 * The gray face returns null: its whole point is to drop the hue, and each
 * window ships its own neutral palette. The caller removes the overrides
 * instead, which also clears the values a previous tinted face left inline.
 */
export function tintVars(id: unknown, face: AppearanceFace): TintVars | null {
  if (face === 'grayscale') return null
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
  if (!vars) {
    // Hand the face back to its own stylesheet, and drop what a previous
    // tinted face left behind.
    for (const suffix of ['accent', 'accent-hover', 'accent-rgb', 'accent-subtle', 'accent-glow']) {
      target.style.removeProperty(name(suffix))
    }
    return
  }
  target.style.setProperty(name('accent'), vars.accent)
  target.style.setProperty(name('accent-hover'), vars.accentHover)
  target.style.setProperty(name('accent-rgb'), vars.accentRgb)
  target.style.setProperty(name('accent-subtle'), vars.accentSubtle)
  target.style.setProperty(name('accent-glow'), vars.accentGlow)
}
