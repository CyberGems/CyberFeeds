import { create } from 'zustand'
import { getTranslations } from '@shared/translations'
import { resolveLanguage } from '@shared/languages'
import type { Article, ArticleQuery } from '../types'
import { useFeedsStore } from './feeds.store'
import { useSettingsStore } from './settings.store'
import { useToastsStore } from './toasts.store'

/**
 * Applies an optimistic list update, runs the IPC call and rolls it back if it
 * fails, so the UI never stays ahead of the database. Rollbacks only touch rows
 * that still carry the optimistic value, so a newer change to the same row is
 * never overwritten.
 */
async function withRollback(
  apply: () => void,
  rollback: () => void,
  request: () => Promise<unknown>,
  label: string
): Promise<boolean> {
  apply()
  try {
    await request()
    return true
  } catch (error) {
    rollback()
    console.error(`[Articles] ${label} failed, rolled back:`, error)
    // Tell the user too: a rolled back action looks like nothing happened.
    const language = resolveLanguage(useSettingsStore.getState().settings.language)
    useToastsStore.getState().show({
      title: getTranslations(language).common.updateFailed,
      variant: 'error'
    })
    return false
  }
}

interface ArticlesState {
  articles: Article[]
  totalCount: number
  incomingCount: number
  loading: boolean
  loadingMore: boolean
  currentQuery: ArticleQuery

  load: (query: ArticleQuery) => Promise<void>
  loadMore: () => Promise<void>
  setIncomingCount: (count: number) => void
  applyIncomingArticles: () => Promise<void>
  markRead: (id: string, read: boolean) => Promise<void>
  markAllRead: (feedId?: string) => Promise<void>
  markAllFilteredRead: (query?: ArticleQuery | boolean) => Promise<void>
  markMultipleRead: (ids: string[], read: boolean) => Promise<void>
  starArticle: (id: string, starred: boolean) => Promise<void>
  pinArticle: (id: string, pinned: boolean) => Promise<{ ok: boolean; pinnedAt: number | null }>
  deleteArticle: (id: string) => Promise<void>
  deleteMultiple: (ids: string[]) => Promise<void>
  deleteAllActiveArticles: (starredOnly?: boolean) => Promise<void>
  deleteAllFilteredArticles: (query?: ArticleQuery) => Promise<void>
  unstarAllArticles: () => Promise<void>
  restoreArticle: (id: string) => Promise<void>
  restoreAllTrash: () => Promise<void>
  purgeArticle: (id: string) => Promise<void>
  emptyTrash: () => Promise<void>
  removeArticleFromList: (id: string) => void
  refresh: () => Promise<void>
}

const PAGE_SIZE = 60
const ARTICLE_LOAD_TIMEOUT_MS = 15_000

let latestLoadRequest = 0

/**
 * Bumped whenever the article list is replaced wholesale (new query, refresh,
 * trash emptied). Row updates keep it, so a page in flight can tell "the list
 * changed under me" from "someone marked an article as read".
 */
let listGeneration = 0

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Article loading timed out after ${timeoutMs}ms`)),
          timeoutMs
        )
      })
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

function areQueriesEqual(a: ArticleQuery, b: ArticleQuery): boolean {
  if (a === b) return true
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) return false
  for (const k of keysA) {
    // Values are compared generically: a scalar, or an array compared element
    // by element.
    const valA = (a as Record<string, unknown>)[k]
    const valB = (b as Record<string, unknown>)[k]
    if (Array.isArray(valA) && Array.isArray(valB)) {
      if (valA.length !== valB.length || !valA.every((v, i) => v === valB[i])) return false
    } else if (valA !== valB) {
      return false
    }
  }
  return true
}

function sortFavoriteArticles(articles: Article[]): Article[] {
  return [...articles].sort((a, b) => {
    const aPinned = a.pinnedAt != null ? 1 : 0
    const bPinned = b.pinnedAt != null ? 1 : 0
    if (aPinned !== bPinned) return bPinned - aPinned
    if (aPinned && bPinned) {
      const diff = (b.pinnedAt ?? 0) - (a.pinnedAt ?? 0)
      if (diff !== 0) return diff
    }
    if (b.pubDate !== a.pubDate) return b.pubDate - a.pubDate
    if (b.id > a.id) return 1
    if (b.id < a.id) return -1
    return 0
  })
}

export const useArticlesStore = create<ArticlesState>((set, get) => ({
  articles: [],
  totalCount: 0,
  incomingCount: 0,
  loading: false,
  loadingMore: false,
  currentQuery: {},

  load: async (query) => {
    const isSameQuery = areQueriesEqual(query, get().currentQuery) && get().articles.length > 0
    if (isSameQuery) {
      await get().refresh()
      return
    }
    const requestId = ++latestLoadRequest
    listGeneration++
    set({
      loading: true,
      loadingMore: false,
      currentQuery: query,
      articles: [],
      totalCount: 0,
      incomingCount: 0
    })
    const q = { ...query, limit: PAGE_SIZE, offset: 0 }
    try {
      const [articles, totalCount] = await withTimeout(
        Promise.all([window.api.getArticles(q), window.api.getArticleCount(query)]),
        ARTICLE_LOAD_TIMEOUT_MS
      )
      if (requestId !== latestLoadRequest) return
      set({ articles, totalCount })
    } catch (error) {
      if (requestId !== latestLoadRequest) return
      console.error('[Articles] Failed to load articles:', error)
      set({ articles: [], totalCount: 0 })
    } finally {
      if (requestId === latestLoadRequest) set({ loading: false })
    }
  },

  loadMore: async () => {
    const { articles, totalCount, loadingMore, currentQuery } = get()
    if (loadingMore || articles.length >= totalCount) return
    const generation = listGeneration
    set({ loadingMore: true })
    try {
      const more = await withTimeout(
        window.api.getArticles({ ...currentQuery, limit: PAGE_SIZE, offset: articles.length }),
        ARTICLE_LOAD_TIMEOUT_MS
      )
      const current = get()
      // A query change or a wholesale list replacement makes this page stale
      // (its offset no longer matches). Row updates such as read/star/delete do
      // not, so they must not throw the page away.
      if (current.currentQuery !== currentQuery || listGeneration !== generation) return
      const known = new Set(current.articles.map((article) => article.id))
      const fresh = more.filter((article) => !known.has(article.id))
      if (fresh.length > 0) set({ articles: [...current.articles, ...fresh] })
    } catch (error) {
      console.error('[Articles] Failed to load more articles:', error)
    } finally {
      if (get().currentQuery === currentQuery) set({ loadingMore: false })
    }
  },

  markRead: async (id, read) => {
    const article = get().articles.find((a) => a.id === id)
    if (!article || article.deletedAt) return
    const previous = article.read
    await withRollback(
      () =>
        set((s) => ({
          articles: s.articles.map((a) => (a.id === id ? { ...a, read: read ? 1 : 0 } : a))
        })),
      () =>
        set((s) => ({
          articles: s.articles.map((a) =>
            a.id === id && a.read === (read ? 1 : 0) ? { ...a, read: previous } : a
          )
        })),
      () => window.api.markRead(id, read),
      'markRead'
    )
    useFeedsStore.getState().refreshUnreadCounts()
  },

  markAllRead: async (feedId) => {
    const previous = new Map(
      get()
        .articles.filter((a) => !feedId || a.feedId === feedId)
        .map((a) => [a.id, a.read])
    )
    await withRollback(
      () =>
        set((s) => ({
          articles: s.articles.map((a) => (!feedId || a.feedId === feedId ? { ...a, read: 1 } : a))
        })),
      () =>
        set((s) => ({
          articles: s.articles.map((a) =>
            previous.has(a.id) && a.read === 1 ? { ...a, read: previous.get(a.id) ?? a.read } : a
          )
        })),
      () => window.api.markAllRead(feedId),
      'markAllRead'
    )
    useFeedsStore.getState().refreshUnreadCounts()
  },

  markAllFilteredRead: async (query = false) => {
    await window.api.markAllFilteredRead(query)
    await get().refresh()
    useFeedsStore.getState().refreshUnreadCounts()
  },

  starArticle: async (id, starred) => {
    const article = get().articles.find((a) => a.id === id)
    if (!article || article.deletedAt) return
    const previousStarred = article.starred
    const previousPinnedAt = article.pinnedAt ?? null
    const nextStarred = starred ? 1 : 0
    await withRollback(
      () =>
        set((s) => ({
          articles: s.articles.map((a) =>
            a.id === id ? { ...a, starred: nextStarred, pinnedAt: starred ? a.pinnedAt : null } : a
          )
        })),
      () =>
        set((s) => ({
          articles: s.articles.map((a) =>
            a.id === id && a.starred === nextStarred
              ? { ...a, starred: previousStarred, pinnedAt: previousPinnedAt }
              : a
          )
        })),
      () => window.api.starArticle(id, starred),
      'starArticle'
    )
    useFeedsStore.getState().refreshUnreadCounts()
  },

  pinArticle: async (id, pinned) => {
    const nextPinnedAt = pinned ? Date.now() : null
    const article = get().articles.find((a) => a.id === id)
    if (article?.deletedAt) {
      return { ok: false, pinnedAt: article.pinnedAt ?? null }
    }

    if (article) {
      const previousStarred = article.starred
      const previousPinnedAt = article.pinnedAt ?? null
      set((s) => {
        const updated = s.articles.map((a) =>
          a.id === id ? { ...a, starred: pinned ? 1 : a.starred, pinnedAt: nextPinnedAt } : a
        )
        return {
          articles: s.currentQuery.starredOnly ? sortFavoriteArticles(updated) : updated
        }
      })
      try {
        await window.api.pinArticle(id, pinned, nextPinnedAt ?? undefined)
        if (pinned && !previousStarred) {
          useFeedsStore.getState().refreshUnreadCounts()
        }
        if (get().currentQuery.starredOnly && !pinned && get().articles.length < get().totalCount) {
          await get().refresh()
        }
        return { ok: true, pinnedAt: nextPinnedAt }
      } catch (error) {
        set((s) => {
          const rolledBack = s.articles.map((a) =>
            a.id === id && a.pinnedAt === nextPinnedAt
              ? { ...a, starred: previousStarred, pinnedAt: previousPinnedAt }
              : a
          )
          return {
            articles: s.currentQuery.starredOnly ? sortFavoriteArticles(rolledBack) : rolledBack
          }
        })
        console.error('[Articles] pinArticle failed, rolled back:', error)
        const language = resolveLanguage(useSettingsStore.getState().settings.language)
        useToastsStore.getState().show({
          title: getTranslations(language).common.updateFailed,
          variant: 'error'
        })
        return { ok: false, pinnedAt: previousPinnedAt }
      }
    }

    try {
      const res = await window.api.pinArticle(id, pinned, nextPinnedAt ?? undefined)
      if (pinned) {
        useFeedsStore.getState().refreshUnreadCounts()
      }
      return { ok: true, pinnedAt: res?.pinnedAt ?? nextPinnedAt }
    } catch (error) {
      console.error('[Articles] pinArticle failed:', error)
      const language = resolveLanguage(useSettingsStore.getState().settings.language)
      useToastsStore.getState().show({
        title: getTranslations(language).common.updateFailed,
        variant: 'error'
      })
      return { ok: false, pinnedAt: null }
    }
  },

  deleteArticle: async (id) => {
    const article = get().articles.find((a) => a.id === id)
    if (!article || article.deletedAt) return
    const previous = article.deletedAt ?? null
    const deletedAt = Date.now()
    await withRollback(
      () =>
        set((s) => ({
          articles: s.articles.map((a) => (a.id === id ? { ...a, deletedAt } : a))
        })),
      () =>
        set((s) => ({
          articles: s.articles.map((a) =>
            a.id === id && a.deletedAt === deletedAt ? { ...a, deletedAt: previous } : a
          )
        })),
      () => window.api.deleteArticle(id),
      'deleteArticle'
    )
    useFeedsStore.getState().refreshUnreadCounts()
  },

  removeArticleFromList: (id) => {
    set((s) => {
      const exists = s.articles.some((a) => a.id === id)
      if (!exists) return s
      return {
        articles: s.articles.filter((a) => a.id !== id),
        totalCount: Math.max(0, s.totalCount - 1)
      }
    })
  },

  deleteMultiple: async (ids) => {
    const activeIds = get()
      .articles.filter((a) => ids.includes(a.id) && !a.deletedAt)
      .map((a) => a.id)
    if (activeIds.length === 0) return
    const previous = new Map(
      get()
        .articles.filter((a) => activeIds.includes(a.id))
        .map((a) => [a.id, a.deletedAt ?? null])
    )
    const deletedAt = Date.now()
    await withRollback(
      () =>
        set((s) => ({
          articles: s.articles.map((a) => (activeIds.includes(a.id) ? { ...a, deletedAt } : a))
        })),
      () =>
        set((s) => ({
          articles: s.articles.map((a) =>
            previous.has(a.id) && a.deletedAt === deletedAt
              ? { ...a, deletedAt: previous.get(a.id) }
              : a
          )
        })),
      () => window.api.deleteMultipleArticles(activeIds),
      'deleteMultiple'
    )
    useFeedsStore.getState().refreshUnreadCounts()
  },

  deleteAllActiveArticles: async (starredOnly = false) => {
    await window.api.deleteAllActiveArticles(starredOnly)
    await get().refresh()
    useFeedsStore.getState().refreshUnreadCounts()
  },

  deleteAllFilteredArticles: async (query) => {
    await window.api.deleteAllFilteredArticles(query ?? get().currentQuery)
    await get().refresh()
    useFeedsStore.getState().refreshUnreadCounts()
  },

  unstarAllArticles: async () => {
    await window.api.unstarAllArticles()
    await get().refresh()
    useFeedsStore.getState().refreshUnreadCounts()
  },

  restoreArticle: async (id) => {
    let removedArticle: Article | undefined
    let removedIndex = -1
    await withRollback(
      () =>
        set((s) => {
          removedIndex = s.articles.findIndex((a) => a.id === id)
          if (removedIndex < 0) return s
          removedArticle = s.articles[removedIndex]
          return {
            articles: s.articles.filter((a) => a.id !== id),
            totalCount: Math.max(0, s.totalCount - 1)
          }
        }),
      () =>
        set((s) => {
          if (!removedArticle || s.articles.some((a) => a.id === id)) return s
          const next = [...s.articles]
          next.splice(Math.min(removedIndex, next.length), 0, removedArticle)
          return { articles: next, totalCount: s.totalCount + 1 }
        }),
      () => window.api.restoreArticle(id),
      'restoreArticle'
    )
    useFeedsStore.getState().refreshUnreadCounts()
  },

  restoreAllTrash: async () => {
    const wasViewingTrash = Boolean(get().currentQuery.trashOnly)
    const query = get().currentQuery
    const previousArticles = get().articles
    const previousTotal = get().totalCount
    const ok = await withRollback(
      () => {
        if (wasViewingTrash) {
          listGeneration++
          set({ articles: [], totalCount: 0 })
        }
      },
      () => {
        if (wasViewingTrash && get().currentQuery === query) {
          set({ articles: previousArticles, totalCount: previousTotal })
        }
      },
      () => window.api.restoreAllTrash(),
      'restoreAllTrash'
    )
    if (ok && !wasViewingTrash) {
      await get().refresh()
    }
    useFeedsStore.getState().refreshUnreadCounts()
  },

  purgeArticle: async (id) => {
    let removedArticle: Article | undefined
    let removedIndex = -1
    await withRollback(
      () =>
        set((s) => {
          removedIndex = s.articles.findIndex((a) => a.id === id)
          if (removedIndex < 0) return s
          removedArticle = s.articles[removedIndex]
          return {
            articles: s.articles.filter((a) => a.id !== id),
            totalCount: Math.max(0, s.totalCount - 1)
          }
        }),
      () =>
        set((s) => {
          if (!removedArticle || s.articles.some((a) => a.id === id)) return s
          const next = [...s.articles]
          next.splice(Math.min(removedIndex, next.length), 0, removedArticle)
          return { articles: next, totalCount: s.totalCount + 1 }
        }),
      () => window.api.purgeArticle(id),
      'purgeArticle'
    )
    useFeedsStore.getState().refreshUnreadCounts()
  },

  emptyTrash: async () => {
    const wasViewingTrash = Boolean(get().currentQuery.trashOnly)
    const query = get().currentQuery
    const previousArticles = get().articles
    const previousTotal = get().totalCount
    await withRollback(
      () => {
        if (wasViewingTrash) {
          listGeneration++
          set({ articles: [], totalCount: 0 })
        }
      },
      () => {
        if (wasViewingTrash && get().currentQuery === query) {
          set({ articles: previousArticles, totalCount: previousTotal })
        }
      },
      () => window.api.emptyTrash(),
      'emptyTrash'
    )
    useFeedsStore.getState().refreshUnreadCounts()
  },

  markMultipleRead: async (ids, read) => {
    const previous = new Map(
      get()
        .articles.filter((a) => ids.includes(a.id))
        .map((a) => [a.id, a.read])
    )
    if (previous.size === 0) return
    await withRollback(
      () =>
        set((s) => ({
          articles: s.articles.map((a) => (ids.includes(a.id) ? { ...a, read: read ? 1 : 0 } : a))
        })),
      () =>
        set((s) => ({
          articles: s.articles.map((a) =>
            previous.has(a.id) && a.read === (read ? 1 : 0)
              ? { ...a, read: previous.get(a.id) ?? a.read }
              : a
          )
        })),
      () => Promise.all(ids.map((id) => window.api.markRead(id, read))),
      'markMultipleRead'
    )
    useFeedsStore.getState().refreshUnreadCounts()
  },

  refresh: async () => {
    const { currentQuery, articles: currentArticles } = get()
    if (Object.keys(currentQuery).length === 0) return
    const q = { ...currentQuery, limit: Math.max(PAGE_SIZE, currentArticles.length), offset: 0 }
    const [articles, totalCount] = await Promise.all([
      window.api.getArticles(q),
      window.api.getArticleCount(currentQuery)
    ])
    if (get().currentQuery === currentQuery) {
      listGeneration++
      set({ articles, totalCount, incomingCount: 0 })
    }
  },

  setIncomingCount: (incomingCount) => set({ incomingCount }),

  // Applying the pending pill loads every article the query currently counts
  // (with a small margin), not just as many rows as were already loaded: the
  // old refresh-based path fetched max(PAGE_SIZE, loaded), so applying a
  // partially accumulated pill moved the list by only a fraction of the
  // announced count and left the rest pending for yet another pill.
  applyIncomingArticles: async () => {
    const { currentQuery, articles: currentArticles, incomingCount } = get()
    set({ incomingCount: 0 })
    if (Object.keys(currentQuery).length === 0) return
    const total = await window.api.getArticleCount(currentQuery)
    const limit = Math.max(
      PAGE_SIZE,
      currentArticles.length + incomingCount + 50,
      Math.min(total, 20000)
    )
    const [articles, totalCount] = await Promise.all([
      window.api.getArticles({ ...currentQuery, limit, offset: 0 }),
      window.api.getArticleCount(currentQuery)
    ])
    if (get().currentQuery === currentQuery) set({ articles, totalCount })
  }
}))

// Dev-only test seam: lets CDP tooling drive store operations directly to
// reproduce races (loadMore vs refresh) in a controlled way. `env` is absent
// when the store is imported by Node tests instead of Vite.
if (import.meta.env?.DEV) {
  ;(window as unknown as { __articlesStore?: typeof useArticlesStore }).__articlesStore =
    useArticlesStore
}
