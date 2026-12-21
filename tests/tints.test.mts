// Runs on Node 22.18 or newer: the test imports the TypeScript module directly
// and relies on Node's built-in type stripping (declared in package.json engines).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DEFAULT_TINT,
  TINTS,
  applyTintVars,
  normalizeTintId,
  tintVars,
  type TintTarget
} from '../src/shared/tints.ts'

test('the default tint is cyan first, includes silver, and has a value per face', () => {
  assert.equal(DEFAULT_TINT, 'cyan')
  assert.equal(TINTS[0].id, 'cyan')
  assert.ok(TINTS.some((tint) => tint.id === 'silver'))
  for (const tint of TINTS) {
    assert.match(tint.dark, /^#[0-9a-f]{6}$/)
    assert.match(tint.light, /^#[0-9a-f]{6}$/)
    assert.notEqual(tint.dark, tint.light, `${tint.id} paints the same value on both faces`)
  }
})

test('an unknown or missing tint falls back to the default', () => {
  for (const value of [undefined, null, '', 'magenta', 7, {}]) {
    assert.equal(normalizeTintId(value), DEFAULT_TINT)
  }
  assert.equal(normalizeTintId('pink'), 'pink')
  assert.equal(normalizeTintId('silver'), 'silver')
  // Ids that left the set resolve to their successor instead of the default.
  assert.equal(normalizeTintId('orange'), 'amber')
  assert.equal(normalizeTintId('mint'), 'green')
})

test('every pair of tints is visibly apart on both faces', () => {
  // Two swatches that differ only in name are a trap: the colour is the whole
  // control. The floor is the one SUITE-TINTS.md sets (CIE Lab distance 20).
  const lab = (hex: string): number[] => {
    const [r, g, b] = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16))
      .map((c): number => {
        const s = c / 255
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      })
    const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
    const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
    return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
  }
  const deltaE = (a: string, b: string): number => {
    const [l1, a1, b1] = lab(a)
    const [l2, a2, b2] = lab(b)
    return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
  }
  for (let i = 0; i < TINTS.length; i += 1) {
    for (let j = i + 1; j < TINTS.length; j += 1) {
      // Cyan and silver are frozen by the suite rule, and their pale values
      // converge; that pair is the documented exception.
      if ([TINTS[i].id, TINTS[j].id].sort().join('/') === 'cyan/silver') continue
      for (const face of ['dark', 'light'] as const) {
        const distance = deltaE(TINTS[i][face], TINTS[j][face])
        assert.ok(
          distance >= 20,
          `${TINTS[i].id}/${TINTS[j].id} on ${face} are only ${distance.toFixed(1)} apart`
        )
      }
    }
  }
})

test('the dark face takes the dark value and the pale face the light one', () => {
  const dark = tintVars('pink', 'dark')
  const light = tintVars('pink', 'light')
  assert.ok(dark && light)
  assert.equal(dark.accent, '#ef8fc7')
  assert.equal(light.accent, '#7e2559')
  assert.equal(dark.accentRgb, '239, 143, 199')
  assert.match(dark.accentSubtle, /^rgba\(239, 143, 199, /)
})

test('the gray face preserves the selected tint and supports silver', () => {
  const pink = tintVars('pink', 'grayscale')
  assert.equal(pink.accent, '#ef8fc7')
  assert.equal(pink.accentRgb, '239, 143, 199')
  const silver = tintVars('silver', 'grayscale')
  assert.equal(silver.accent, '#d4d4d8')
  const lightSilver = tintVars('silver', 'light')
  assert.equal(lightSilver.accent, '#4b5563')
})

test('applying a tint writes the family the window asked for', () => {
  const written = new Map()
  const target: TintTarget = {
    style: {
      setProperty: (name, value) => written.set(name, value),
      removeProperty: (name) => written.delete(name)
    }
  }
  applyTintVars(target, 'green', 'dark', 'tray')
  assert.equal(written.get('--tray-accent'), '#a8ff3e')
  assert.equal(written.get('--tray-accent-hover'), '#b8ff61')
  assert.ok(!written.has('--accent'))
})

test('switching to the gray face preserves the selected tint and allows silver', () => {
  const written = new Map()
  const target: TintTarget = {
    style: {
      setProperty: (name, value) => written.set(name, value),
      removeProperty: (name) => written.delete(name)
    }
  }
  applyTintVars(target, 'pink', 'dark', '')
  assert.equal(written.get('--accent'), '#ef8fc7')
  applyTintVars(target, 'pink', 'grayscale', '')
  assert.equal(written.get('--accent'), '#ef8fc7')
  applyTintVars(target, 'silver', 'grayscale', '')
  assert.equal(written.get('--accent'), '#d4d4d8')
})
