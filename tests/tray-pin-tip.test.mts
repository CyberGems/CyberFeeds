import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'

const REPO_ROOT = path.resolve(import.meta.dirname, '..')
const read = (rel: string): string => fs.readFileSync(path.resolve(REPO_ROOT, rel), 'utf8')

test('tray pin tip keeps a shadow bleed, no source highlight, and waits for the icon', () => {
  const css = read('src/renderer/tray-pin/tray-pin.css')
  const tsx = read('src/renderer/tray-pin/TrayPinTip.tsx')
  const main = read('src/main/tray-pin-tip.ts')

  assert.match(css, /\.pin-root\s*\{[^}]*padding:\s*44px/, 'root needs the 44px shadow bleed')
  assert.match(
    css,
    /\.pin-anim-stage:not\(\.is-ready\)\s*\{[^}]*visibility:\s*hidden/,
    'stage must wait for the icon'
  )
  assert.match(
    css,
    /\.pin-anim-tile\.is-source\s*\{[^}]*background:\s*transparent/,
    'source tile must not highlight the icon before pickup'
  )
  assert.match(
    css,
    /\.pin-moving-icon\s*\{[^}]*bottom:\s*72px/,
    'pickup starts at the top flyout row'
  )
  assert.doesNotMatch(
    css.match(/\.pin-moving-icon\s*\{[^}]*\}/)?.[0] ?? '',
    /box-shadow/,
    'dragged icon must not carry a resting tile shadow'
  )
  assert.match(
    css,
    /@keyframes pin-drag[\s\S]*?translate\(23px, 67px\)/,
    'drag lands on the taskbar slot'
  )
  assert.match(
    css,
    /@keyframes pin-cursor[\s\S]*?translate\(1px, -66px\)/,
    'cursor reaches the top row source'
  )
  assert.match(
    css,
    /drop-shadow\(0 4px 5px rgba\(0, 0, 0, 0\.45\)\)/,
    'lift shadow only while dragged'
  )

  assert.match(tsx, /SHELL_PADDING = 44/)
  assert.match(tsx, /iconReady \? 'pin-anim-stage is-ready' : 'pin-anim-stage'/)
  assert.match(tsx, /probe\.decode\(\)/, 'icon is decoded before the choreography starts')
  const sourceIndex = tsx.indexOf('is-source')
  const tilesBeforeSource = tsx.slice(0, sourceIndex).match(/className="pin-anim-tile"/g) ?? []
  assert.equal(tilesBeforeSource.length, 1, 'source tile must be the second flyout tile (top row)')

  assert.match(main, /const width = 456/)
  assert.match(main, /width: 456,\n\s+height: 360/)
})
