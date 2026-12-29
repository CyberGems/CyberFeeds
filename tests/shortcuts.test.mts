import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  canonicalizeAccelerator,
  isValidAccelerator,
  matchesAccelerator,
  normalizeShortcuts
} from '../src/shared/shortcuts.ts'
import { DEFAULT_SETTINGS, type KeyboardShortcuts } from '../src/shared/types.ts'

function keyEvent(
  key: string,
  modifiers: Partial<Pick<KeyboardEvent, 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>> = {},
  code?: string
): KeyboardEvent {
  return {
    key,
    code: code ?? '',
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    metaKey: false,
    ...modifiers
  } as KeyboardEvent
}

test('normalizeShortcuts keeps the user global/local scope choice', () => {
  const shortcuts = normalizeShortcuts({
    ...DEFAULT_SETTINGS.shortcuts,
    notifications: { enabled: true, accelerator: 'Ctrl+K', global: false },
    settings: { enabled: true, accelerator: 'Ctrl+,', global: false },
    fetch: { enabled: true, accelerator: 'Ctrl+J', global: false }
  })
  assert.equal(shortcuts.notifications.global, false)
  assert.equal(shortcuts.settings.global, false)
  assert.equal(shortcuts.fetch.global, false)
  assert.equal(shortcuts.notifications.accelerator, 'Ctrl+K')
})

test('normalizeShortcuts rejects malformed accelerators and falls back to the default', () => {
  const malformed = ['Ctrl+Ctrl+K', 'Ctrl+', 'F99', 'Ctrl+NotAKey', 'Alt+F4', 'F25']
  for (const accelerator of malformed) {
    const shortcuts = normalizeShortcuts({
      ...DEFAULT_SETTINGS.shortcuts,
      notifications: { enabled: true, accelerator, global: true }
    })
    assert.equal(
      shortcuts.notifications.accelerator,
      DEFAULT_SETTINGS.shortcuts.notifications.accelerator,
      accelerator
    )
    assert.equal(shortcuts.notifications.enabled, DEFAULT_SETTINGS.shortcuts.notifications.enabled)
  }
})

test('normalizeShortcuts clears a later duplicate enabled shortcut', () => {
  const shortcuts = normalizeShortcuts({
    ...DEFAULT_SETTINGS.shortcuts,
    showHide: { enabled: true, accelerator: 'Ctrl+K', global: true },
    notifications: { enabled: true, accelerator: 'Control+K', global: true },
    settings: { enabled: true, accelerator: 'Shift+Ctrl+J', global: true },
    fetch: { enabled: true, accelerator: 'Ctrl+Shift+J', global: true }
  })
  assert.equal(shortcuts.showHide.accelerator, 'Ctrl+K')
  assert.equal(shortcuts.notifications.enabled, false)
  assert.equal(shortcuts.notifications.accelerator, '')
  assert.equal(shortcuts.settings.accelerator, 'Shift+Ctrl+J')
  assert.equal(shortcuts.fetch.enabled, false)
  assert.equal(shortcuts.fetch.accelerator, '')
})

test('isValidAccelerator accepts real chords and rejects malformed ones', () => {
  for (const valid of ['', 'F3', 'F24', 'Ctrl+K', 'CmdOrCtrl+Shift+/', 'Alt+F', 'Ctrl+,']) {
    assert.equal(isValidAccelerator(valid), true, valid)
  }
  for (const invalid of [
    'Ctrl+Ctrl+K',
    'Ctrl+',
    '+K',
    'F25',
    'F99',
    'Alt+F4',
    'Ctrl+Shift',
    'Ctrl+K+L',
    'Ctrl+Whatever'
  ]) {
    assert.equal(isValidAccelerator(invalid), false, invalid)
  }
})

test('canonicalizeAccelerator folds modifier aliases and ordering', () => {
  assert.equal(canonicalizeAccelerator('Control+K'), 'ctrl+k')
  assert.equal(canonicalizeAccelerator('CmdOrCtrl+K'), 'ctrl+k')
  assert.equal(canonicalizeAccelerator('Shift+Ctrl+K'), 'ctrl+shift+k')
  assert.equal(canonicalizeAccelerator('Ctrl+Shift+K'), 'ctrl+shift+k')
  assert.equal(canonicalizeAccelerator('Ctrl+/'), 'ctrl+/')
})

test('matchesAccelerator handles aliases and rejects an extra Meta modifier', () => {
  assert.equal(matchesAccelerator(keyEvent('k', { ctrlKey: true }), 'Ctrl+K'), true)
  assert.equal(matchesAccelerator(keyEvent('k', { ctrlKey: true }), 'Control+K'), true)
  assert.equal(matchesAccelerator(keyEvent('k', { ctrlKey: true }), 'CmdOrCtrl+K'), true)
  assert.equal(matchesAccelerator(keyEvent('k', { metaKey: true }), 'CmdOrCtrl+K'), true)
  assert.equal(matchesAccelerator(keyEvent('k', { ctrlKey: true, metaKey: true }), 'Ctrl+K'), false)
  assert.equal(
    matchesAccelerator(keyEvent('k', { ctrlKey: true, metaKey: true }), 'Ctrl+Meta+K'),
    true
  )
  assert.equal(
    matchesAccelerator(keyEvent('k', { ctrlKey: true, metaKey: true }), 'CmdOrCtrl+Meta+K'),
    true
  )
  assert.equal(
    matchesAccelerator(keyEvent('k', { shiftKey: true, ctrlKey: true }), 'Ctrl+Shift+K'),
    true
  )
  assert.equal(matchesAccelerator(keyEvent('k', { ctrlKey: true }), 'Ctrl+Shift+K'), false)
  assert.equal(matchesAccelerator(keyEvent('K', { ctrlKey: true }, 'KeyK'), 'Ctrl+k'), true)
})

test('normalizeShortcuts still returns a full KeyboardShortcuts shape', () => {
  const shortcuts: KeyboardShortcuts = normalizeShortcuts(null)
  assert.deepEqual(shortcuts, DEFAULT_SETTINGS.shortcuts)
})
