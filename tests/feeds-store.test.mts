// Feeds store tests: real store with stubbed window.api and settings store.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../src/shared/types.ts'

type Handler = (...args: unknown[]) => unknown
const handlers: Record<string, Handler> = {}
const saved: unknown[] = []
const api = new Proxy(
  {},
  {
    get:
      (_target, property) =>
      (...args: unknown[]): unknown => {
        const handler = typeof property === 'string' ? handlers[property] : undefined
        return handler ? handler(...args) : Promise.resolve(undefined)
      }
  }
)
;(globalThis as { window?: unknown }).window = { api }

function stub(name: string, handler: Handler): void {
  handlers[name] = handler
}

function resetStubs(): void {
  for (const key of Object.keys(handlers)) delete handlers[key]
  saved.length = 0
  stub('getFeeds', () => Promise.resolve([]))
  stub('getFolders', () => Promise.resolve([]))
  stub('getUnreadCounts', () => Promise.resolve({ unread: {}, starred: 0, all: 0, total: {} }))
  stub('getTrashCount', () => Promise.resolve(0))
  stub('saveSettings', (settings) => {
    saved.push(settings)
    return Promise.resolve({ ok: true })
  })
}

const { useFeedsStore } = await import('../src/renderer/src/store/feeds.store.ts')
const { useSettingsStore } = await import('../src/renderer/src/store/settings.store.ts')

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

test('loadAll resets loading when the IPC calls fail', async () => {
  resetStubs()
  stub('getFeeds', () => Promise.reject(new Error('ipc down')))
  useFeedsStore.setState({ loading: true })
  await useFeedsStore.getState().loadAll()
  assert.equal(useFeedsStore.getState().loading, false)
})

test('deleteFeed persists removal of the feed notification filter', async () => {
  resetStubs()
  stub('deleteFeed', () => Promise.resolve({ ok: true }))
  useFeedsStore.setState({
    feeds: [{ id: 'f1', title: 'Feed', url: 'https://example.com', folderId: '', errorCount: 0 }]
  })
  useSettingsStore.setState({
    settings: {
      ...DEFAULT_SETTINGS,
      notifications: { ...DEFAULT_SETTINGS.notifications, feedFilters: ['f1', 'f2'] }
    }
  })
  await useFeedsStore.getState().deleteFeed('f1')
  await flush()
  assert.deepEqual(useSettingsStore.getState().settings.notifications.feedFilters, ['f2'])
  assert.equal(saved.length, 1)
  assert.deepEqual(
    (saved[0] as { notifications: { feedFilters: string[] } }).notifications.feedFilters,
    ['f2']
  )
})

test('deleteAllFeeds clears notification filters', async () => {
  resetStubs()
  stub('deleteAllFeeds', () => Promise.resolve({ ok: true, deleted: 2 }))
  useSettingsStore.setState({
    settings: {
      ...DEFAULT_SETTINGS,
      notifications: { ...DEFAULT_SETTINGS.notifications, feedFilters: ['f1', 'f2'] }
    }
  })
  const result = await useFeedsStore.getState().deleteAllFeeds()
  await flush()
  assert.equal(result.deleted, 2)
  assert.deepEqual(useSettingsStore.getState().settings.notifications.feedFilters, [])
  assert.equal(saved.length, 1)
})
