// Settings store tests: the real store with a stubbed window.api.
import assert from 'node:assert/strict'
import { test } from 'node:test'

let saveSettings: (settings: unknown) => Promise<unknown> = () => Promise.resolve()
;(globalThis as { window?: unknown }).window = {
  api: { saveSettings: (settings: unknown) => saveSettings(settings) }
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
