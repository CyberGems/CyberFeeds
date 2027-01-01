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

  assert.match(main, /const width = 468/)
  assert.match(main, /width: 468,/)

  assert.match(css, /\.pin-card\s*\{[^}]*width:\s*380px/, 'card fits the widest locale pair')
  assert.match(css, /\.pin-actions\s*\{[^}]*flex-wrap:\s*nowrap/, 'buttons stay on one row')
  assert.match(
    css,
    /\.pin-btn\s*\{[^}]*white-space:\s*nowrap;[^}]*flex-shrink:\s*0;/,
    'labels never break or shrink'
  )
  assert.match(
    css,
    /\.pin-btn-icon\s*\{[^}]*width:\s*12px;[^}]*height:\s*12px;/,
    'buttons carry a 12 px icon'
  )
  const actionsStart = tsx.indexOf('className="pin-actions"')
  const actionsBlock = tsx.slice(actionsStart)
  const settingsIndex = actionsBlock.indexOf('className="pin-btn pin-btn-secondary"')
  const gotItIndex = actionsBlock.indexOf('className="pin-btn pin-btn-primary"')
  assert.ok(
    settingsIndex > -1 && gotItIndex > settingsIndex,
    'settings is the left secondary button and Got it the right primary'
  )
  const settingsMarkup = actionsBlock.slice(settingsIndex, gotItIndex)
  assert.match(settingsMarkup, /onClick=\{openSettings\}/)
  assert.match(settingsMarkup, /<circle cx="12" cy="12" r="3"/)
  const gotItMarkup = actionsBlock.slice(gotItIndex)
  assert.match(gotItMarkup, /onClick=\{dismiss\}/)
  assert.match(gotItMarkup, /M7 10v12/)
  assert.match(gotItMarkup, /\{t\.gotIt\}/)

  const slotKeyframes = css.slice(css.indexOf('@keyframes pin-slot'))
  assert.match(
    slotKeyframes,
    /^@keyframes pin-slot\s*\{\s*0%,\s*35%\s*\{[^}]*border-color:\s*transparent;[^}]*opacity:\s*0;/,
    'collapsed slot must be fully invisible'
  )
  assert.match(
    slotKeyframes,
    /93%\s*\{[^}]*width:\s*24px;[^}]*opacity:\s*0;/,
    'highlight fades out before it collapses'
  )
  assert.match(
    slotKeyframes,
    /97%,\s*100%\s*\{[^}]*width:\s*0;[^}]*border-color:\s*transparent;[^}]*opacity:\s*0;/
  )
})
