import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import { sanitizeIncomingSettings, sanitizeRestoredSettings } from '../src/main/settings-payload.ts'
import { DEFAULT_SETTINGS, type AppSettings } from '../src/shared/types.ts'

function sanitized(payload: Record<string, unknown>): AppSettings {
  const result = sanitizeIncomingSettings({ ...DEFAULT_SETTINGS, ...payload })
  assert.ok(result, 'expected settings to be accepted')
  return result
}

test('rejects non object payloads', () => {
  for (const value of [null, undefined, 'settings', 42, []]) {
    assert.equal(sanitizeIncomingSettings(value), null)
  }
})

test('keyword lists are always string arrays', () => {
  assert.deepEqual(
    sanitized({ filters: { ...DEFAULT_SETTINGS.filters, muteKeywords: 'oops' } }).filters
      .muteKeywords,
    []
  )
  assert.deepEqual(
    sanitized({
      filters: { ...DEFAULT_SETTINGS.filters, muteKeywords: ['a', 1, 'b', null] }
    }).filters.muteKeywords,
    ['a', 'b']
  )
  assert.deepEqual(
    sanitized({
      filters: { ...DEFAULT_SETTINGS.filters, priorityKeywords: { not: 'an array' } }
    }).filters.priorityKeywords,
    []
  )
})

test('an invalid mute action falls back to hide', () => {
  assert.equal(
    sanitized({ filters: { ...DEFAULT_SETTINGS.filters, muteAction: 'explode' } }).filters
      .muteAction,
    'hide'
  )
  assert.equal(
    sanitized({ filters: { ...DEFAULT_SETTINGS.filters, muteAction: 'autoRead' } }).filters
      .muteAction,
    'autoRead'
  )
})

test('notification filters and recent searches are string arrays', () => {
  const settings = sanitized({
    notifications: { ...DEFAULT_SETTINGS.notifications, feedFilters: 'feed-1' },
    recentSearches: 'rust'
  })
  assert.deepEqual(settings.notifications.feedFilters, [])
  assert.deepEqual(settings.recentSearches, [])

  const mixed = sanitized({
    notifications: { ...DEFAULT_SETTINGS.notifications, feedFilters: ['f1', 2, 'f2'] },
    recentSearches: ['one', {}, 'two']
  })
  assert.deepEqual(mixed.notifications.feedFilters, ['f1', 'f2'])
  assert.deepEqual(mixed.recentSearches, ['one', 'two'])
})

test('a malformed nested object is replaced, not spread', () => {
  const settings = sanitized({ notifications: 'not an object', autoBackup: 7, filters: [] })
  assert.equal(typeof settings.notifications, 'object')
  assert.equal(settings.notifications.popupScale, DEFAULT_SETTINGS.notifications.popupScale)
  assert.equal(settings.notifications['0'], undefined)
  assert.deepEqual(settings.autoBackup, DEFAULT_SETTINGS.autoBackup)
  assert.deepEqual(settings.filters, DEFAULT_SETTINGS.filters)
})

test('shortcuts are rebuilt entry by entry', () => {
  const settings = sanitized({
    shortcuts: {
      showHide: null,
      notifications: { accelerator: 42, enabled: 'yes' },
      settings: { accelerator: 'Ctrl+,' },
      fetch: 'nope'
    }
  })
  const shortcuts = settings.shortcuts
  assert.equal(typeof shortcuts.showHide.enabled, 'boolean')
  assert.equal(typeof shortcuts.showHide.accelerator, 'string')
  assert.equal(shortcuts.showHide.global, true)
  assert.equal(
    shortcuts.notifications.accelerator,
    DEFAULT_SETTINGS.shortcuts.notifications.accelerator
  )
  assert.equal(shortcuts.notifications.enabled, DEFAULT_SETTINGS.shortcuts.notifications.enabled)
  assert.equal(shortcuts.settings.accelerator, 'Ctrl+,')
  assert.equal(shortcuts.fetch.global, true)
})

test('shortcuts null does not throw', () => {
  const settings = sanitized({ shortcuts: null })
  assert.deepEqual(settings.shortcuts, DEFAULT_SETTINGS.shortcuts)
})

test('sanitizing settings preserves the app/global scope and drops duplicate chords', () => {
  const settings = sanitized({
    shortcuts: {
      ...DEFAULT_SETTINGS.shortcuts,
      notifications: { enabled: true, accelerator: 'Ctrl+K', global: false },
      settings: { enabled: true, accelerator: 'Control+K', global: false },
      fetch: { enabled: true, accelerator: 'Ctrl+Ctrl+J', global: false }
    }
  })
  assert.equal(settings.shortcuts.notifications.global, false)
  assert.equal(settings.shortcuts.notifications.accelerator, 'Ctrl+K')
  assert.equal(settings.shortcuts.settings.enabled, false)
  assert.equal(settings.shortcuts.settings.accelerator, '')
  assert.equal(settings.shortcuts.fetch.accelerator, DEFAULT_SETTINGS.shortcuts.fetch.accelerator)
})

test('restoring a backup sanitizes executable paths and keeps current fields', () => {
  const safeBrowserPath = path.resolve('firefox.exe')
  const current: AppSettings = {
    ...DEFAULT_SETTINGS,
    customBrowserPath: safeBrowserPath,
    pollingInterval: 30
  }
  const restored = sanitizeRestoredSettings(current, {
    customBrowserPath: 'evil/payload.exe',
    notifications: {
      ...DEFAULT_SETTINGS.notifications,
      soundFile: 'evil/sound.wav'
    },
    autoBackup: { ...DEFAULT_SETTINGS.autoBackup, customPath: 'relative/path' },
    pollingInterval: 60
  })
  assert.equal(restored.customBrowserPath, '')
  assert.equal(restored.notifications.soundFile, DEFAULT_SETTINGS.notifications.soundFile)
  assert.equal(restored.autoBackup.customPath, DEFAULT_SETTINGS.autoBackup.customPath)
  assert.equal(restored.pollingInterval, 60)

  // A safe absolute path is still allowed by the same policy as settings:save.
  const safe = sanitizeRestoredSettings(current, {
    customBrowserPath: path.resolve('browser.exe')
  })
  assert.equal(safe.customBrowserPath, path.resolve('browser.exe'))
})

test('paths, scale, tint and interval are normalized', () => {
  const settings = sanitized({
    customBrowserPath: 'relative/path.exe',
    interfaceScale: 'huge',
    tint: 'not-a-tint',
    pollingInterval: 99999,
    autoBackup: { ...DEFAULT_SETTINGS.autoBackup, customPath: 'relative' }
  })
  assert.equal(settings.customBrowserPath, DEFAULT_SETTINGS.customBrowserPath)
  assert.equal(settings.interfaceScale, DEFAULT_SETTINGS.interfaceScale)
  assert.equal(settings.tint, DEFAULT_SETTINGS.tint)
  assert.equal(settings.pollingInterval, 1440)
  assert.equal(settings.autoBackup.customPath, DEFAULT_SETTINGS.autoBackup.customPath)

  assert.equal(sanitized({ pollingInterval: 0 }).pollingInterval, 1)
  assert.equal(
    sanitized({ pollingInterval: 'soon' }).pollingInterval,
    DEFAULT_SETTINGS.pollingInterval
  )
  assert.equal(sanitized({ interfaceScale: 120 }).interfaceScale, 120)
})

test('accent intensity defaults to 100 and is clamped and rounded to the step', () => {
  assert.equal(sanitized({}).colorIntensity, 100)
  assert.equal(sanitized({ colorIntensity: 62 }).colorIntensity, 60)
  assert.equal(sanitized({ colorIntensity: 55 }).colorIntensity, 55)
  assert.equal(sanitized({ colorIntensity: 140 }).colorIntensity, 100)
  assert.equal(sanitized({ colorIntensity: -5 }).colorIntensity, 0)
  assert.equal(sanitized({ colorIntensity: '62' }).colorIntensity, 60)
  assert.equal(sanitized({ colorIntensity: 'not-a-number' }).colorIntensity, 100)
  assert.equal(sanitizeRestoredSettings(DEFAULT_SETTINGS, { colorIntensity: 3 }).colorIntensity, 5)
})
