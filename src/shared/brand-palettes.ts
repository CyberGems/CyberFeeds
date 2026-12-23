/**
 * Adaptive branding palettes and sanitized vector mark for CyberFeeds.
 *
 * Calibrated from _Branding/palette.json and _Branding/svg/cyberfeeds.svg.
 * Pure TypeScript with zero DOM, Node, React, or Electron imports so the main
 * process, renderer, tray menu, pin tip, and Node test runner share one source.
 */

export interface BrandPalette {
  base: string
  mid: string
  bright: string
  line: string
  tab: string
}

export interface BrandIconTokens extends BrandPalette {
  iconBright: string
  iconMid: string
}

export type BrandFace = 'dark' | 'grayscale' | 'light'

export interface BrandVarTarget {
  style: {
    setProperty(name: string, value: string): void
    removeProperty(name: string): void
  }
}

const BRAND_TINT_IDS = [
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

type BrandTintId = (typeof BRAND_TINT_IDS)[number]

const LEGACY_BRAND_TINT_IDS: Record<string, BrandTintId> = {
  orange: 'amber',
  mint: 'green'
}

export const BRAND_PALETTES: Record<BrandFace, Record<BrandTintId, BrandPalette>> = {
  dark: {
    cyan: { base: '#11161f', mid: '#249bb3', bright: '#5fd4e8', line: '#e6e8ec', tab: '#7bc6d4' },
    blue: { base: '#11161f', mid: '#4b83d6', bright: '#7caef5', line: '#e6e8ec', tab: '#9fc2f5' },
    violet: { base: '#11161f', mid: '#8c6dc7', bright: '#b89ced', line: '#e6e8ec', tab: '#cab5f2' },
    pink: { base: '#11161f', mid: '#c45b8f', bright: '#e88cb8', line: '#e6e8ec', tab: '#f0b0ce' },
    rose: { base: '#11161f', mid: '#c2526b', bright: '#e88298', line: '#e6e8ec', tab: '#f0a8b8' },
    red: { base: '#11161f', mid: '#c45454', bright: '#eb8383', line: '#e6e8ec', tab: '#f2a8a8' },
    coral: { base: '#11161f', mid: '#c76d50', bright: '#eb977a', line: '#e6e8ec', tab: '#f2b8a2' },
    amber: { base: '#11161f', mid: '#bf8b38', bright: '#e5b865', line: '#e6e8ec', tab: '#edd093' },
    green: { base: '#11161f', mid: '#439c68', bright: '#76cc98', line: '#e6e8ec', tab: '#9fd9b6' },
    silver: { base: '#11161f', mid: '#87919e', bright: '#bcc5d1', line: '#e6e8ec', tab: '#d2d8e0' }
  },
  grayscale: {
    cyan: { base: '#1c1c20', mid: '#249bb3', bright: '#5fd4e8', line: '#e2e2e6', tab: '#7bc6d4' },
    blue: { base: '#1c1c20', mid: '#4b83d6', bright: '#7caef5', line: '#e2e2e6', tab: '#9fc2f5' },
    violet: { base: '#1c1c20', mid: '#8c6dc7', bright: '#b89ced', line: '#e2e2e6', tab: '#cab5f2' },
    pink: { base: '#1c1c20', mid: '#c45b8f', bright: '#e88cb8', line: '#e2e2e6', tab: '#f0b0ce' },
    rose: { base: '#1c1c20', mid: '#c2526b', bright: '#e88298', line: '#e2e2e6', tab: '#f0a8b8' },
    red: { base: '#1c1c20', mid: '#c45454', bright: '#eb8383', line: '#e2e2e6', tab: '#f2a8a8' },
    coral: { base: '#1c1c20', mid: '#c76d50', bright: '#eb977a', line: '#e2e2e6', tab: '#f2b8a2' },
    amber: { base: '#1c1c20', mid: '#bf8b38', bright: '#e5b865', line: '#e2e2e6', tab: '#edd093' },
    green: { base: '#1c1c20', mid: '#439c68', bright: '#76cc98', line: '#e2e2e6', tab: '#9fd9b6' },
    silver: { base: '#1c1c1c', mid: '#8e8e8e', bright: '#c2c2c2', line: '#e2e2e2', tab: '#d6d6d6' }
  },
  light: {
    cyan: { base: '#1a2430', mid: '#1f8499', bright: '#1993ad', line: '#f0f3f7', tab: '#5cb3c4' },
    blue: { base: '#19202e', mid: '#3b6fc2', bright: '#3f78d1', line: '#f0f4fa', tab: '#7fa6e0' },
    violet: { base: '#1e1a2b', mid: '#7658b5', bright: '#7e5ec2', line: '#f4f1fa', tab: '#a892d6' },
    pink: { base: '#241821', mid: '#b0487c', bright: '#bd4d85', line: '#f8f0f5', tab: '#d689b0' },
    rose: { base: '#24181e', mid: '#b0405a', bright: '#bd4560', line: '#f8f0f3', tab: '#d68396' },
    red: { base: '#241818', mid: '#b04545', bright: '#bd4a4a', line: '#f8f1f1', tab: '#d68989' },
    coral: { base: '#211c1e', mid: '#b55b3e', bright: '#c46243', line: '#f5f2f0', tab: '#d99882' },
    amber: { base: '#241e16', mid: '#a67326', bright: '#b87e28', line: '#f8f5ee', tab: '#cfa96b' },
    green: { base: '#18241e', mid: '#338556', bright: '#37945e', line: '#f0f7f2', tab: '#76b891' },
    silver: { base: '#1f242c', mid: '#7a8391', bright: '#626c7a', line: '#f1f3f6', tab: '#a5adb8' }
  }
}

export const BRAND_ICON_VIEWBOX = '0 0 4016 4016'

export const BRAND_ICON_PATHS = {
  base: 'M589 0l2838 0c324,0 589,265 589,589l0 2838c0,324 -265,589 -589,589l-2838 0c-324,0 -589,-265 -589,-589l0 -2838c0,-324 265,-589 589,-589z',
  waveOuter:
    'M766 456c-226,20 -361,257 -281,454 37,89 104,157 196,191 63,24 104,19 174,22 529,18 935,190 1282,465 19,14 35,28 52,44l52 44c60,52 184,188 231,251 132,179 227,329 312,566 76,211 111,415 118,658 4,124 2,192 95,294 129,140 399,146 530,-48 69,-102 59,-190 56,-326 -6,-403 -140,-877 -334,-1217 -47,-82 -166,-273 -233,-350l-88 -107c-16,-19 -30,-32 -46,-50 -26,-32 -160,-166 -195,-193l-104 -87c-168,-134 -325,-234 -540,-338 -272,-131 -594,-220 -907,-257 -108,-12 -263,-25 -370,-16z',
  waveInner:
    'M745 1539c-99,18 -175,68 -226,146 -15,22 -31,56 -41,86 -33,103 -13,208 45,294 175,257 406,37 810,310 171,116 342,307 402,591 16,75 22,147 22,225 0,73 24,143 59,192 159,227 518,182 609,-90 37,-112 9,-331 -13,-449 -25,-135 -69,-261 -122,-374 -206,-442 -619,-775 -1099,-888 -110,-26 -333,-63 -446,-43z',
  dot: 'M851 2635c-236,14 -426,223 -408,480 16,236 216,436 472,415 60,-4 123,-24 170,-49 417,-230 242,-876 -234,-846z'
} as const

function normalizeBrandTint(value: unknown): BrandTintId {
  const id = typeof value === 'string' ? (LEGACY_BRAND_TINT_IDS[value] ?? value) : value
  return BRAND_TINT_IDS.includes(id as BrandTintId) ? (id as BrandTintId) : 'cyan'
}

function brandFaceOf(theme: string | undefined | null): BrandFace {
  return theme === 'light' ? 'light' : theme === 'grayscale' ? 'grayscale' : 'dark'
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16)
  ]
}

function toHex(r: number, g: number, b: number): string {
  const byte = (n: number): string =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0')
  return `#${byte(r)}${byte(g)}${byte(b)}`
}

function mixHex(a: string, b: string, weightA: number): string {
  const [r1, g1, b1] = parseHex(a)
  const [r2, g2, b2] = parseHex(b)
  const wB = 1 - weightA
  return toHex(r1 * weightA + r2 * wB, g1 * weightA + g2 * wB, b1 * weightA + b2 * wB)
}

export function resolveBrandPalette(face: BrandFace, tintId: unknown): BrandPalette {
  return BRAND_PALETTES[face][normalizeBrandTint(tintId)]
}

/**
 * Resolves icon fill tokens with verified contrast against the dark icon body:
 * - Waves (`iconBright`): `bright` on dark/grayscale (>= 6.53:1) and `tab` on light (>= 6.16:1).
 * - Lower dot (`iconMid`): `mid` on dark/grayscale (>= 3.81:1) and 60% `tab` + 40% `mid`
 *   on light (>= 4.66:1) so it stays crisp across every tint.
 */
export function resolveBrandIconTokens(face: BrandFace, tintId: unknown): BrandIconTokens {
  const palette = resolveBrandPalette(face, tintId)
  if (face === 'light') {
    return {
      ...palette,
      iconBright: palette.tab,
      iconMid: mixHex(palette.tab, palette.mid, 0.6)
    }
  }
  return {
    ...palette,
    iconBright: palette.bright,
    iconMid: palette.mid
  }
}

export function applyBrandVars(target: BrandVarTarget, tintId: unknown, theme: string): void {
  const tokens = resolveBrandIconTokens(brandFaceOf(theme), tintId)
  target.style.setProperty('--brand-base', tokens.base)
  target.style.setProperty('--brand-mid', tokens.mid)
  target.style.setProperty('--brand-bright', tokens.bright)
  target.style.setProperty('--brand-line', tokens.line)
  target.style.setProperty('--brand-tab', tokens.tab)
  target.style.setProperty('--brand-icon-bright', tokens.iconBright)
  target.style.setProperty('--brand-icon-mid', tokens.iconMid)
}
