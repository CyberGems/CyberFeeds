// Settings store tests: the real store with a stubbed window.api.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../src/shared/types.ts'

let saveSettings: (settings: unknown) => Promise<unknown> = () => Promise.resolve()
let getSettings: () => Promise<unknown> = () => Promise.resolve(DEFAULT_SETTINGS)
;(globalThis as { window?: unknown }).window = {
  api: {
    saveSettings: (settings: unknown) => saveSettings(settings),
    getSettings: () => getSettings()
  }
}

const { useSettingsStore } = await import('../src/renderer/src/store/settings.store.ts')
const { useToastsStore } = await import('../src/renderer/src/store/toasts.store.ts')

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

test('a successful update applies the change and shows no toast', async () => {
  saveSettings = () => Promise.resolve()
  useToastsStore.setState({ toasts: [] })

  useSettingsStore.getState().update({ pollingInterval: 30 })
  await flush()

  assert.equal(useSettingsStore.getState().settings.pollingInterval, 30)
  assert.equal(useToastsStore.getState().toasts.length, 0)
})

test('load deep-merges a partial settings payload from main', async () => {
  getSettings = () =>
    Promise.resolve({
      language: 'es',
      notifications: { feedFilters: ['f1'] },
      autoBackup: { enabled: false },
      shortcuts: {
        notifications: { enabled: true, accelerator: 'Ctrl+K', global: false }
      }
    })
  await useSettingsStore.getState().load()
  const settings = useSettingsStore.getState().settings
  assert.equal(useSettingsStore.getState().loaded, true)
  assert.equal(settings.language, 'es')
  assert.deepEqual(settings.notifications.feedFilters, ['f1'])
  assert.equal(settings.notifications.enabled, DEFAULT_SETTINGS.notifications.enabled)
  assert.equal(settings.autoBackup.enabled, false)
  assert.equal(settings.autoBackup.frequency, DEFAULT_SETTINGS.autoBackup.frequency)
  assert.equal(settings.filters.muteAction, DEFAULT_SETTINGS.filters.muteAction)
  assert.equal(settings.shortcuts.notifications.global, false)
  assert.equal(
    settings.shortcuts.showHide.accelerator,
    DEFAULT_SETTINGS.shortcuts.showHide.accelerator
  )
})

test('a failed update keeps the optimistic value but shows an error toast', async () => {
  saveSettings = () => Promise.reject(new Error('ipc down'))
  useToastsStore.setState({ toasts: [] })

  useSettingsStore.getState().update({ pollingInterval: 45 })
  await flush()

  assert.equal(useSettingsStore.getState().settings.pollingInterval, 45)
  const toasts = useToastsStore.getState().toasts
  assert.equal(toasts.length, 1)
  assert.equal(toasts[0].variant, 'error')
})
