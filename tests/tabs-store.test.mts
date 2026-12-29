// Tabs store tests: real store with localStorage and window.api stubs.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../src/shared/types.ts'

const storage = new Map<string, string>()
;(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (key: string): string | null => storage.get(key) ?? null,
  setItem: (key: string, value: string): void => {
    storage.set(key, String(value))
  },
  removeItem: (key: string): void => {
    storage.delete(key)
  }
}

let articleLookup: (id: string) => unknown = () => null
;(globalThis as { window?: unknown }).window = {
  api: {
    getArticleById: (id: string) => Promise.resolve(articleLookup(id))
  }
}

const { useTabsStore } = await import('../src/renderer/src/store/tabs.store.ts')
const { useSettingsStore } = await import('../src/renderer/src/store/settings.store.ts')

test('openTab uses the localized fallback title from the catalog', () => {
  storage.clear()
  useSettingsStore.setState({
    settings: { ...DEFAULT_SETTINGS, language: 'es' }
  })
  useTabsStore.setState({ tabs: [], activeTabId: null })
  useTabsStore.getState().openTab({ id: 'a1', title: '   ' })
  assert.equal(useTabsStore.getState().tabs[0].title, 'Sin título')
})

test('restoreSession falls back to the localized title when the stored title is empty', async () => {
  storage.clear()
  useSettingsStore.setState({
    settings: { ...DEFAULT_SETTINGS, language: 'de' }
  })
  storage.set(
    'cyberfeeds_article_tabs_session',
    JSON.stringify({
      tabs: [{ id: 'a1', title: '', feedId: 'f1' }],
      activeTabId: 'a1'
    })
  )
  articleLookup = (id) =>
    id === 'a1'
      ? { id: 'a1', feedId: 'f1', title: '', link: 'https://example.com', deletedAt: null }
      : null
  await useTabsStore.getState().restoreSession()
  assert.equal(useTabsStore.getState().tabs[0].title, 'Unbenannt')
})
