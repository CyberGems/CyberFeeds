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
})

test('the dark face takes the dark value and the pale face the light one', () => {
  const dark = tintVars('pink', 'dark')
  const light = tintVars('pink', 'light')
  assert.ok(dark && light)
  assert.equal(dark.accent, '#ff86b1')
  assert.equal(light.accent, '#b2003f')
  assert.equal(dark.accentRgb, '255, 134, 177')
  assert.match(dark.accentSubtle, /^rgba\(255, 134, 177, /)
})

test('the gray face preserves the selected tint and supports silver', () => {
  const pink = tintVars('pink', 'grayscale')
  assert.equal(pink.accent, '#ff86b1')
  assert.equal(pink.accentRgb, '255, 134, 177')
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
  applyTintVars(target, 'mint', 'dark', 'tray')
  assert.equal(written.get('--tray-accent'), '#45e0c0')
  assert.equal(written.get('--tray-accent-hover'), '#66e6cb')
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
  assert.equal(written.get('--accent'), '#ff86b1')
  applyTintVars(target, 'pink', 'grayscale', '')
  assert.equal(written.get('--accent'), '#ff86b1')
  applyTintVars(target, 'silver', 'grayscale', '')
  assert.equal(written.get('--accent'), '#d4d4d8')
})
