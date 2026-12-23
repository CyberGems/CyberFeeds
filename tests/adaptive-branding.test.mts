import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import {
  BRAND_ICON_PATHS,
  BRAND_ICON_VIEWBOX,
  BRAND_PALETTES,
  resolveBrandIconTokens,
  resolveBrandPalette
} from '../src/shared/brand-palettes.ts'
import { applyTintVars, type TintTarget } from '../src/shared/tints.ts'

const REPO_ROOT = path.resolve(import.meta.dirname, '..')
const FACES = ['dark', 'grayscale', 'light'] as const
const TINT_IDS = [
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

function luminance(hex: string): number {
  const clean = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4]
    .map((offset) => parseInt(clean.slice(offset, offset + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

test('all 30 palettes match _Branding/palette.json when available', () => {
  const palettePath = path.resolve(REPO_ROOT, '..', '_Branding', 'palette.json')
  if (!fs.existsSync(palettePath)) return

  const master = JSON.parse(fs.readFileSync(palettePath, 'utf8')).global as Record<
    string,
    Record<string, { base: string; mid: string; bright: string; line: string; tab: string }>
  >
  const keyMap = { dark: 'default', grayscale: 'gray', light: 'light' } as const

  for (const face of FACES) {
    for (const tint of TINT_IDS) {
      assert.deepEqual(BRAND_PALETTES[face][tint], master[keyMap[face]][tint], `${face}/${tint}`)
    }
  }
})

test('grayscale silver is monochrome and unknown or legacy tint ids normalize', () => {
  const silver = resolveBrandPalette('grayscale', 'silver')
  for (const hex of Object.values(silver)) {
    const clean = hex.replace('#', '')
    assert.equal(clean.slice(0, 2), clean.slice(2, 4), `Expected monochrome hex: ${hex}`)
    assert.equal(clean.slice(2, 4), clean.slice(4, 6), `Expected monochrome hex: ${hex}`)
  }

  for (const face of FACES) {
    const cyan = resolveBrandPalette(face, 'cyan')
    assert.deepEqual(resolveBrandPalette(face, undefined), cyan)
    assert.deepEqual(resolveBrandPalette(face, ''), cyan)
    assert.deepEqual(resolveBrandPalette(face, 'unknown'), cyan)
    assert.deepEqual(resolveBrandPalette(face, 'orange'), resolveBrandPalette(face, 'amber'))
    assert.deepEqual(resolveBrandPalette(face, 'mint'), resolveBrandPalette(face, 'green'))
  }
})

test('brand icon waves clear 6:1 and dot clears contrast across all 30 pairs', () => {
  for (const face of FACES) {
    for (const tint of TINT_IDS) {
      const tokens = resolveBrandIconTokens(face, tint)
      const waveRatio = contrast(tokens.iconBright, tokens.base)
      const dotRatio = contrast(tokens.iconMid, tokens.base)
      assert.ok(
        waveRatio >= 6.0,
        `${face}/${tint} wave contrast ${waveRatio.toFixed(2)}:1 is below 6.0:1`
      )
      const minDot = face === 'light' ? 4.5 : 3.8
      assert.ok(
        dotRatio >= minDot,
        `${face}/${tint} dot contrast ${dotRatio.toFixed(2)}:1 is below ${minDot}:1`
      )
    }
  }
})

test('applyTintVars writes brand vars while isolating accent prefix', () => {
  for (const prefix of ['', 'tray', 'pin']) {
    const written = new Map<string, string>()
    const target: TintTarget = {
      style: {
        setProperty: (name, value) => written.set(name, value),
        removeProperty: (name) => written.delete(name)
      }
    }
    applyTintVars(target, 'amber', 'light', prefix)
    const accentKey = prefix ? `--${prefix}-accent` : '--accent'
    assert.equal(written.get(accentKey), '#785200')
    if (prefix) assert.equal(written.has('--accent'), false)
    assert.equal(written.get('--brand-base'), BRAND_PALETTES.light.amber.base)
    assert.equal(written.get('--brand-icon-bright'), BRAND_PALETTES.light.amber.tab)
    assert.ok(written.get('--brand-icon-mid'))
  }
})

test('sanitized SVG paths exist and source guards preserve fixed OS/tray/tutorial icons', () => {
  assert.equal(BRAND_ICON_VIEWBOX, '0 0 4016 4016')
  assert.ok(BRAND_ICON_PATHS.base.length > 20)
  assert.ok(BRAND_ICON_PATHS.waveOuter.length > 50)
  assert.ok(BRAND_ICON_PATHS.waveInner.length > 50)
  assert.ok(BRAND_ICON_PATHS.dot.length > 20)

  const adaptiveFiles = [
    'src/renderer/src/components/TopBar.tsx',
    'src/renderer/src/components/AboutModal.tsx',
    'src/renderer/src/components/OnboardingWizard.tsx',
    'src/renderer/src/components/SettingsPanel.tsx',
    'src/renderer/src/components/WelcomeLounge.tsx',
    'src/renderer/src/components/ArticleList.tsx',
    'src/renderer/tray/TrayMenu.tsx'
  ]
  for (const rel of adaptiveFiles) {
    const src = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8')
    assert.doesNotMatch(src, /resources\/icon\.png/, `${rel} still imports resources/icon.png`)
  }

  const pinTip = fs.readFileSync(
    path.join(REPO_ROOT, 'src/renderer/tray-pin/TrayPinTip.tsx'),
    'utf8'
  )
  assert.match(pinTip, /BRAND_ICON_PATHS/, 'TrayPinTip header should use adaptive SVG')
  assert.equal(
    (pinTip.match(/src=\{brandIconPng\}/g) ?? []).length,
    3,
    'TrayPinTip tutorial animation must keep all 3 fixed official cyan PNG icons'
  )

  const trayMain = fs.readFileSync(path.join(REPO_ROOT, 'src/main/tray.ts'), 'utf8')
  assert.match(trayMain, /tray-frame-\$\{frameNumber\}\.png/)
  assert.match(trayMain, /icon\.ico/)
})
