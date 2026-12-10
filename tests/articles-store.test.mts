// Renderer store tests: the store is imported for real, with a stub for
// window.api. Run with the test resolver so `@shared/*` and extensionless
// imports resolve like they do in the app.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Article } from '../src/shared/types.ts'

type Handler = (...args: unknown[]) => unknown

const handlers: Record<string, Handler> = {}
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
  stub('getUnreadCounts', () => Promise.resolve({ unread: {}, starred: 0, all: 0, total: {} }))
  stub('getTrashCount', () => Promise.resolve(0))
}

const { useArticlesStore } = await import('../src/renderer/src/store/articles.store.ts')
const { useToastsStore } = await import('../src/renderer/src/store/toasts.store.ts')

function article(id: string, overrides: Partial<Article> = {}): Article {
  return {
    id,
    feedId: 'f1',
    title: id,
    link: `https://example.com/${id}`,
    pubDate: 0,
    content: '',
    snippet: '',
    read: 0,
    starred: 0,
    guid: id,
    ...overrides
  }
}

function resetStore(articles: Article[], totalCount = articles.length): void {
  useArticlesStore.setState({
    articles,
    totalCount,
    incomingCount: 0,
    loading: false,
    loadingMore: false,
    currentQuery: { feedId: 'f1' }
  })
  useToastsStore.setState({ toasts: [] })
}

test('loadMore keeps the page when a row is updated meanwhile', async () => {
  resetStubs()
  let resolvePage: (value: Article[]) => void = () => {}
  stub('getArticles', (query) => {
    const offset = (query as { offset?: number }).offset ?? 0
    if (offset > 0) return new Promise<Article[]>((resolve) => (resolvePage = resolve))
    return Promise.resolve([])
  })
  stub('markRead', () => Promise.resolve(undefined))
  resetStore([article('a'), article('b')], 4)

  const loading = useArticlesStore.getState().loadMore()
  await useArticlesStore.getState().markRead('a', true)
  assert.equal(useArticlesStore.getState().articles[0].read, 1)

  resolvePage([article('c'), article('d')])
  await loading

  assert.deepEqual(
    useArticlesStore.getState().articles.map((item) => item.id),
    ['a', 'b', 'c', 'd']
  )
  assert.equal(useArticlesStore.getState().articles[0].read, 1)
  assert.equal(useArticlesStore.getState().loadingMore, false)
})

test('loadMore drops its page when the list is replaced meanwhile', async () => {
  resetStubs()
  let resolvePage: (value: Article[]) => void = () => {}
  stub('getArticles', (query) => {
    const offset = (query as { offset?: number }).offset ?? 0
    if (offset > 0) return new Promise<Article[]>((resolve) => (resolvePage = resolve))
    return Promise.resolve([article('x')])
  })
  stub('getArticleCount', () => Promise.resolve(1))
  resetStore([article('a')], 2)

  const loading = useArticlesStore.getState().loadMore()
  await useArticlesStore.getState().refresh()
  resolvePage([article('b')])
  await loading

  assert.deepEqual(
    useArticlesStore.getState().articles.map((item) => item.id),
    ['x']
  )
})

test('markRead rolls back and shows a toast when the IPC call fails', async () => {
  resetStubs()
  stub('markRead', () => Promise.reject(new Error('ipc down')))
  resetStore([article('a', { read: 0 })])

  await useArticlesStore.getState().markRead('a', true)

  assert.equal(useArticlesStore.getState().articles[0].read, 0)
  const toasts = useToastsStore.getState().toasts
  assert.equal(toasts.length, 1)
  assert.equal(toasts[0].variant, 'error')
})

test('starArticle rolls back when the IPC call fails', async () => {
  resetStubs()
  stub('starArticle', () => Promise.reject(new Error('ipc down')))
  resetStore([article('a', { starred: 1 })])

  await useArticlesStore.getState().starArticle('a', false)

  assert.equal(useArticlesStore.getState().articles[0].starred, 1)
})

test('deleteArticle rolls back its deletedAt when the IPC call fails', async () => {
  resetStubs()
  stub('deleteArticle', () => Promise.reject(new Error('ipc down')))
  resetStore([article('a')])

  await useArticlesStore.getState().deleteArticle('a')

  assert.equal(useArticlesStore.getState().articles[0].deletedAt, null)
})

test('a successful update keeps the new value and shows no toast', async () => {
  resetStubs()
  stub('markRead', () => Promise.resolve(undefined))
  resetStore([article('a', { read: 0 })])

  await useArticlesStore.getState().markRead('a', true)

  assert.equal(useArticlesStore.getState().articles[0].read, 1)
  assert.equal(useToastsStore.getState().toasts.length, 0)
})
