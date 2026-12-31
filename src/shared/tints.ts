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

/** Current intensity scale: 100 is the certified tint and the slider only mutes it. */
export const COLOR_INTENSITY_SCALE = '2'
export const DEFAULT_COLOR_INTENSITY = 100
export const COLOR_INTENSITY_STEP = 5
/** Softest saturation multiplier at intensity 0: the reviewed suite floor. */
export const MIN_COLOR_INTENSITY_MULTIPLIER = 0.35

export function normalizeColorIntensity(value: unknown): number {
  const parsed =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number.parseInt(value, 10)
        : Number.NaN
  if (!Number.isFinite(parsed)) return DEFAULT_COLOR_INTENSITY
  return Math.max(
    0,
    Math.min(100, Math.round(parsed / COLOR_INTENSITY_STEP) * COLOR_INTENSITY_STEP)
  )
}

function intensityMultiplier(intensity: number): number {
  return (
    MIN_COLOR_INTENSITY_MULTIPLIER +
    (normalizeColorIntensity(intensity) / 100) * (1 - MIN_COLOR_INTENSITY_MULTIPLIER)
  )
}

type Rgb = [number, number, number]

function parseHexTuple(hex: string): Rgb | null {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return null
  return [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16)) as Rgb
}

function rgbToHex(rgb: readonly number[]): string {
  return (
    '#' +
    rgb
      .map((channel) =>
        Math.max(0, Math.min(255, Math.round(channel)))
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  )
}

function rgbToHsl([r, g, b]: Rgb): { h: number; s: number; l: number } {
  const red = r / 255
  const green = g / 255
  const blue = b / 255
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l: l * 100 }
  const delta = max - min
  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min)
  let h: number
  if (max === red) h = ((green - blue) / delta + (green < blue ? 6 : 0)) * 60
  else if (max === green) h = ((blue - red) / delta + 2) * 60
  else h = ((red - green) / delta + 4) * 60
  return { h, s: s * 100, l: l * 100 }
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  const hue = (((h % 360) + 360) % 360) / 360
  const sat = Math.max(0, Math.min(100, s)) / 100
  const light = Math.max(0, Math.min(100, l)) / 100
  if (sat === 0) {
    const grey = Math.round(light * 255)
    return [grey, grey, grey]
  }
  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat
  const p = 2 * light - q
  const channel = (t: number): number => {
    let value = t
    if (value < 0) value += 1
    if (value > 1) value -= 1
    if (value < 1 / 6) return p + (q - p) * 6 * value
    if (value < 0.5) return q
    if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6
    return p
  }
  return [
    Math.round(channel(hue + 1 / 3) * 255),
    Math.round(channel(hue) * 255),
    Math.round(channel(hue - 1 / 3) * 255)
  ]
}

function relativeLuminance([r, g, b]: Rgb): number {
  const linear = [r, g, b].map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
}

function contrastRatio(a: Rgb, b: Rgb): number {
  const high = Math.max(relativeLuminance(a), relativeLuminance(b))
  const low = Math.min(relativeLuminance(a), relativeLuminance(b))
  return (high + 0.05) / (low + 0.05)
}

/**
 * Mutes a colour by scaling its HSL saturation while keeping relative
 * luminance. WCAG contrast depends on luminance alone, so every certified
 * text and fill ratio survives any intensity unchanged.
 */
function muteRgb(rgb: Rgb, multiplier: number, side: 'above' | 'below'): Rgb {
  if (multiplier === 1) return rgb
  const hsl = rgbToHsl(rgb)
  if (hsl.s === 0) return rgb
  const newS = Math.max(5, Math.min(100, Math.round(hsl.s * multiplier)))
  const target = relativeLuminance(rgb)
  let low = 0
  let high = 100
  for (let step = 0; step < 24; step += 1) {
    const middle = (low + high) / 2
    if (relativeLuminance(hslToRgb(hsl.h, newS, middle)) < target) low = middle
    else high = middle
  }
  const lightness = (low + high) / 2
  const acceptable = (candidate: Rgb): boolean =>
    side === 'below'
      ? relativeLuminance(candidate) <= target
      : relativeLuminance(candidate) >= target
  let muted = hslToRgb(hsl.h, newS, lightness)
  if (!acceptable(muted)) {
    // 8-bit rounding can land a hair on the wrong side of the certified
    // luminance. Nudge lightness until contrast on the face's own surfaces
    // stays at or above the value it was certified at.
    const direction = side === 'below' ? -0.05 : 0.05
    for (let step = 1; step <= 40; step += 1) {
      const candidate = hslToRgb(hsl.h, newS, lightness + direction * step)
      if (acceptable(candidate)) {
        muted = candidate
        break
      }
    }
  }
  return muted
}

function muteHex(hex: string, intensity: number, side: 'above' | 'below' | null): string {
  if (normalizeColorIntensity(intensity) === DEFAULT_COLOR_INTENSITY) return hex
  const rgb = parseHexTuple(hex)
  if (!rgb) return hex
  return rgbToHex(muteRgb(rgb, intensityMultiplier(intensity), side ?? 'above'))
}

function inkForFace(face: AppearanceFace): Rgb {
  if (face === 'light') return [255, 255, 255]
  if (face === 'grayscale') return [18, 18, 20]
  return [13, 17, 23]
}

/**
 * Hover fill for primary buttons: never darker than the base fill and never
 * below 4.5:1 under its label ink. Returns the base fill when no lighter step
 * keeps that contrast.
 */
function hoverFill(baseRgb: Rgb, ink: Rgb): string {
  const baseLuminance = relativeLuminance(baseRgb)
  for (let mix = 0.04; mix <= 0.4; mix += 0.02) {
    const candidate = baseRgb.map((channel) => Math.round(channel + (255 - channel) * mix)) as Rgb
    if (
      relativeLuminance(candidate) >= baseLuminance - 1e-9 &&
      contrastRatio(candidate, ink) >= 4.5
    ) {
      return rgbToHex(candidate)
    }
  }
  return rgbToHex(baseRgb)
}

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
 * monochrome chrome). Intensity mutes the accent family only; brand tokens
 * stay fixed and are written separately by applyBrandVars.
 */
export function tintVars(
  id: unknown,
  face: AppearanceFace,
  intensity: number = DEFAULT_COLOR_INTENSITY
): TintVars {
  const tint = getTint(id)
  const side = face === 'light' ? 'below' : 'above'
  const accent = muteHex(face === 'light' ? tint.light : tint.dark, intensity, side)
  const accentHoverRaw = muteHex(
    face === 'light' ? tint.lightHover : tint.darkHover,
    intensity,
    side
  )
  const accentRgb = parseHexTuple(accent)!
  const accentHoverRgb = parseHexTuple(accentHoverRaw)!
  const ink = inkForFace(face)
  const accentHover =
    relativeLuminance(accentHoverRgb) >= relativeLuminance(accentRgb) - 1e-9 &&
    contrastRatio(accentHoverRgb, ink) >= 4.5
      ? accentHoverRaw
      : hoverFill(accentRgb, ink)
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

/** Swatch colour for the active theme at the live intensity. */
export function tintSwatchColor(
  id: unknown,
  theme: string,
  intensity: number = DEFAULT_COLOR_INTENSITY
): string {
  return tintVars(id, faceOf(theme), intensity).accent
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
  prefix: string,
  intensity: number = DEFAULT_COLOR_INTENSITY
): void {
  const vars = tintVars(tintId, faceOf(theme), intensity)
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
