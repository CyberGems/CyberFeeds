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

test('the default tint is cyan, and every tint has a value per face', () => {
  assert.equal(DEFAULT_TINT, 'cyan')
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
})

test('the dark face takes the dark value and the pale face the light one', () => {
  const dark = tintVars('pink', 'dark')
  const light = tintVars('pink', 'light')
  assert.ok(dark && light)
  assert.equal(dark.accent, '#ff6a9f')
  assert.equal(light.accent, '#b2003f')
  assert.equal(dark.accentRgb, '255, 106, 159')
  assert.match(dark.accentSubtle, /^rgba\(255, 106, 159, /)
})

test('the gray face hands the palette back to the stylesheet', () => {
  assert.equal(tintVars('pink', 'grayscale'), null)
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

test('switching to the gray face clears what the previous tint left inline', () => {
  const written = new Map()
  const target: TintTarget = {
    style: {
      setProperty: (name, value) => written.set(name, value),
      removeProperty: (name) => written.delete(name)
    }
  }
  applyTintVars(target, 'cyan', 'dark', '')
  assert.equal(written.get('--accent'), '#22d3ee')
  applyTintVars(target, 'cyan', 'grayscale', '')
  assert.equal(written.size, 0, 'the gray face kept an inline accent')
})
