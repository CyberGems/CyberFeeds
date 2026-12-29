import assert from 'node:assert/strict'
import { test } from 'node:test'
import { useUIStore } from '../src/renderer/src/store/ui.store.ts'

test('ui store selects feeds, panels and flags predictably', () => {
  useUIStore.setState({
    selectedFeedId: null,
    selectedArticleId: null,
    activePanel: null,
    unreadOnly: false,
    readOnly: false
  })

  useUIStore.getState().selectFeed('f1', { unreadOnly: true })
  assert.equal(useUIStore.getState().selectedFeedId, 'f1')
  assert.equal(useUIStore.getState().unreadOnly, true)
  assert.equal(useUIStore.getState().activePanel, null)

  useUIStore.getState().openPanel('settings')
  assert.equal(useUIStore.getState().activePanel, 'settings')
  useUIStore.getState().closePanel()
  assert.equal(useUIStore.getState().activePanel, null)

  useUIStore.getState().selectFeed('trash')
  useUIStore.getState().selectArticle('a1')
  assert.equal(useUIStore.getState().selectedArticleId, 'a1')

  useUIStore.getState().setQuickFilter('video')
  useUIStore.getState().setLayout('two-panel')
  assert.equal(useUIStore.getState().quickFilter, 'video')
  assert.equal(useUIStore.getState().layout, 'two-panel')
})
