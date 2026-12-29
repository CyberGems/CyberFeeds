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

test('pinArticle moves newly pinned favorite to the top in starred view and unpinning restores pubDate order', async () => {
  resetStubs()
  stub('pinArticle', (_id, _pinned, pinnedAt) =>
    Promise.resolve({ ok: true, pinnedAt: (pinnedAt as number | undefined) ?? null })
  )
  useArticlesStore.setState({
    articles: [
      article('p1', { starred: 1, pinnedAt: 1000, pubDate: 100 }),
      article('u2', { starred: 1, pinnedAt: null, pubDate: 300 }),
      article('u1', { starred: 1, pinnedAt: null, pubDate: 200 })
    ],
    totalCount: 3,
    incomingCount: 0,
    loading: false,
    loadingMore: false,
    currentQuery: { starredOnly: true }
  })
  useToastsStore.setState({ toasts: [] })

  const pinRes = await useArticlesStore.getState().pinArticle('u1', true)
  assert.equal(pinRes.ok, true)
  assert.equal(typeof pinRes.pinnedAt, 'number')
  assert.deepEqual(
    useArticlesStore.getState().articles.map((item) => item.id),
    ['u1', 'p1', 'u2']
  )

  const unpinRes = await useArticlesStore.getState().pinArticle('u1', false)
  assert.equal(unpinRes.ok, true)
  assert.equal(unpinRes.pinnedAt, null)
  assert.deepEqual(
    useArticlesStore.getState().articles.map((item) => item.id),
    ['p1', 'u2', 'u1']
  )
})

test('pinArticle rolls back order, starred, pinnedAt, and shows an error toast on IPC failure', async () => {
  resetStubs()
  stub('pinArticle', () => Promise.reject(new Error('ipc down')))
  useArticlesStore.setState({
    articles: [
      article('a', { starred: 1, pubDate: 300 }),
      article('b', { starred: 0, pubDate: 100 })
    ],
    totalCount: 2,
    incomingCount: 0,
    loading: false,
    loadingMore: false,
    currentQuery: { starredOnly: true }
  })
  useToastsStore.setState({ toasts: [] })

  const res = await useArticlesStore.getState().pinArticle('b', true)
  assert.equal(res.ok, false)
  assert.equal(res.pinnedAt, null)
  assert.deepEqual(
    useArticlesStore.getState().articles.map((item) => item.id),
    ['a', 'b']
  )
  assert.equal(useArticlesStore.getState().articles[1].starred, 0)
  assert.equal(useArticlesStore.getState().articles[1].pinnedAt, null)
  assert.equal(useToastsStore.getState().toasts.length, 1)
  assert.equal(useToastsStore.getState().toasts[0].variant, 'error')
})

test('restoreArticle rolls back the removed row and count when the IPC call fails', async () => {
  resetStubs()
  stub('restoreArticle', () => Promise.reject(new Error('ipc down')))
  resetStore([article('a', { deletedAt: 10 }), article('b')], 2)

  await useArticlesStore.getState().restoreArticle('a')

  assert.deepEqual(
    useArticlesStore.getState().articles.map((item) => item.id),
    ['a', 'b']
  )
  assert.equal(useArticlesStore.getState().totalCount, 2)
  assert.equal(useToastsStore.getState().toasts.length, 1)
})

test('purgeArticle restores the row and count when the IPC call fails', async () => {
  resetStubs()
  stub('purgeArticle', () => Promise.reject(new Error('ipc down')))
  resetStore([article('a', { deletedAt: 10 }), article('b')], 2)

  await useArticlesStore.getState().purgeArticle('a')

  assert.deepEqual(
    useArticlesStore.getState().articles.map((item) => item.id),
    ['a', 'b']
  )
  assert.equal(useArticlesStore.getState().totalCount, 2)
  assert.equal(useToastsStore.getState().toasts.length, 1)
})

test('emptyTrash restores the trash list when the IPC call fails', async () => {
  resetStubs()
  stub('emptyTrash', () => Promise.reject(new Error('ipc down')))
  resetStore([article('a', { deletedAt: 10 }), article('b', { deletedAt: 20 })], 2)
  useArticlesStore.setState({ currentQuery: { trashOnly: true } })

  await useArticlesStore.getState().emptyTrash()

  assert.deepEqual(
    useArticlesStore.getState().articles.map((item) => item.id),
    ['a', 'b']
  )
  assert.equal(useArticlesStore.getState().totalCount, 2)
  assert.equal(useToastsStore.getState().toasts.length, 1)
})

test('markAllRead rolls back read flags when the IPC call fails', async () => {
  resetStubs()
  stub('markAllRead', () => Promise.reject(new Error('ipc down')))
  resetStore([article('a', { read: 0 }), article('b', { read: 1 })])

  await useArticlesStore.getState().markAllRead('f1')

  assert.deepEqual(
    useArticlesStore.getState().articles.map((item) => item.read),
    [0, 1]
  )
  assert.equal(useToastsStore.getState().toasts.length, 1)
})

test('starArticle(false) clears pinnedAt and rolls back both starred and pinnedAt on IPC failure', async () => {
  resetStubs()
  stub('starArticle', () => Promise.resolve(undefined))
  resetStore([article('a', { starred: 1, pinnedAt: 5000 })])

  await useArticlesStore.getState().starArticle('a', false)
  assert.equal(useArticlesStore.getState().articles[0].starred, 0)
  assert.equal(useArticlesStore.getState().articles[0].pinnedAt, null)

  stub('starArticle', () => Promise.reject(new Error('ipc down')))
  resetStore([article('a', { starred: 1, pinnedAt: 5000 })])
  await useArticlesStore.getState().starArticle('a', false)
  assert.equal(useArticlesStore.getState().articles[0].starred, 1)
  assert.equal(useArticlesStore.getState().articles[0].pinnedAt, 5000)
})
