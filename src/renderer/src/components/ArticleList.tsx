import React, { memo, useRef, useCallback, useEffect, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import {
  Star,
  Pin,
  PinOff,
  Library,
  Mail,
  MailOpen,
  Search,
  ArrowUp,
  Circle,
  CircleDot,
  Link2,
  Image,
  ImageOff,
  ExternalLink,
  Trash2,
  CheckCheck,
  RefreshCw,
  Pause,
  Play,
  X,
  Plus,
  Download,
  Clock,
  History,
  BookOpen,
  Layers,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  Filter
} from 'lucide-react'
import logoPng from '../../../../resources/icon.png'
import { useArticlesStore } from '../store/articles.store'
import { useUIStore } from '../store/ui.store'
import { useTabsStore } from '../store/tabs.store'
import { useFeedsStore } from '../store/feeds.store'
import { useSettingsStore } from '../store/settings.store'
import { useConfirm } from '../hooks/useConfirm'
import ConfirmDialog from './ConfirmDialog'
import type { Article } from '../types'
import { useTranslation } from '../hooks/useTranslation'
import { plural, pluralFamily } from '@shared/plural'
import type { TranslationCatalog } from '@shared/translations'
import Tooltip from './Tooltip'
import { copyArticleImage, featuredThumbImg } from '../lib/copyImage'
import { articleHasVideo } from '@shared/youtube'
import { normalizeSearchText } from '@shared/search-text'
import { getThumbnailUrl } from '@shared/thumbnail-url'
import { useContextMenuKeyboard, focusMenuTrigger } from '../hooks/useContextMenuKeyboard'

function formatDate(ts: number, t: TranslationCatalog): string {
  const d = new Date(ts)
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffH = diffMs / 3600000
  const formatTimeAgo = (val: number, str: string): string =>
    str.includes('{num}') ? str.replace('{num}', String(val)) : `${val}${str}`

  if (diffH < 1)
    return formatTimeAgo(Math.max(1, Math.round(diffMs / 60000)), t.articleList.timeAgo.mAgo)
  if (diffH < 24) return formatTimeAgo(Math.round(diffH), t.articleList.timeAgo.hAgo)
  if (diffH < 48) return t.articleList.yesterday
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/** Feed favicon with graceful letter-avatar fallback */
const MAX_ATTEMPTS = 5
const BACKOFF_MS = [10_000, 30_000, 90_000, 180_000, 300_000] // 10s/30s/1.5m/3m/5m

const FeedFavicon = memo(function FeedFavicon({
  icon,
  title,
  size = 16
}: {
  icon?: string
  title?: string
  size?: number
}) {
  // Retry medicine: if the network is temporarily down, don't permanently fall back.
  const [attempt, setAttempt] = React.useState(0)
  const [failed, setFailed] = React.useState(false)
  const [retryToken, setRetryToken] = React.useState(0)
  const [retryStamp, setRetryStamp] = React.useState(0)

  const retryTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  // Reset retry state when the icon changes, during render (the documented
  // adjust-state pattern) instead of synchronizing state in an effect.
  const [prevIcon, setPrevIcon] = React.useState(icon)
  if (icon !== prevIcon) {
    setPrevIcon(icon)
    setAttempt(0)
    setFailed(false)
    setRetryToken(0)
    setRetryStamp(0)
  }

  // A pending retry belongs to the previous icon; drop it on change.
  React.useEffect(() => {
    return () => {
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current)
        retryTimeoutRef.current = null
      }
    }
  }, [icon])

  React.useEffect(() => {
    return () => {
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current)
        retryTimeoutRef.current = null
      }
    }
  }, [])

  const letter = (title || '?').charAt(0).toUpperCase()
  const colors = [
    '#58a6ff',
    '#3fb950',
    '#d29922',
    '#f0883e',
    '#bc8cff',
    '#39d353',
    '#e3b341',
    '#ff7b72'
  ]
  const color = colors[letter.charCodeAt(0) % colors.length]

  const avatarStyle: React.CSSProperties = {
    width: size,
    height: size,
    borderRadius: 3,
    background: color,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: Math.max(8, size * 0.6),
    fontWeight: 700,
    color: '#0d1117',
    flexShrink: 0,
    lineHeight: 1,
    userSelect: 'none'
  }

  const resolvedSrc = React.useMemo(() => {
    if (!icon) return undefined
    // Data URLs (e.g. bundled suite icons) must be used as-is: appending a
    // query string corrupts the base64 payload and breaks the image.
    if (icon.startsWith('data:')) return icon
    // Ensure retries don't get stuck on a cached failure: a busting query
    // from the retry counter and the stamp taken when the retry fired.
    const sep = icon.includes('?') ? '&' : '?'
    return `${icon}${sep}bb_retry=${retryToken}&t=${retryStamp}`
  }, [icon, retryToken, retryStamp])

  const scheduleRetry = React.useCallback(
    (nextAttempt: number) => {
      if (!icon) return
      if (nextAttempt >= MAX_ATTEMPTS) return

      const delay =
        BACKOFF_MS[Math.min(nextAttempt - 1, BACKOFF_MS.length - 1)] ??
        BACKOFF_MS[BACKOFF_MS.length - 1]

      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current)
      }

      retryTimeoutRef.current = setTimeout(() => {
        setFailed(false)
        setRetryToken((t) => t + 1)
        setRetryStamp(Date.now())
      }, delay)
    },
    [icon]
  )

  if (!icon || failed) {
    // While retrying we show the letter avatar, but we will flip back to img on a successful later load.
    return <span style={avatarStyle}>{letter}</span>
  }

  return (
    <img
      src={resolvedSrc}
      alt=""
      width={size}
      height={size}
      style={{ borderRadius: 3, objectFit: 'contain', flexShrink: 0, display: 'block' }}
      onError={() => {
        const next = attempt + 1
        setAttempt(next)
        setFailed(true)
        scheduleRetry(next)
      }}
      onLoad={() => {
        // If it finally loads, stop falling back.
        setFailed(false)
        setAttempt(0)
        if (retryTimeoutRef.current) {
          clearTimeout(retryTimeoutRef.current)
          retryTimeoutRef.current = null
        }
      }}
    />
  )
})

const formatNum = (val: number): string => String(val).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

function recordRecentSearch(current: string[] | undefined, query: string, limit = 10): string[] {
  const trimmed = query.trim()
  if (!trimmed) return current || []
  const list = current ? [...current] : []
  const filtered = list.filter((item) => item.toLowerCase() !== trimmed.toLowerCase())
  filtered.unshift(trimmed)
  return filtered.slice(0, limit)
}

function removeRecentSearch(current: string[] | undefined, query: string): string[] {
  const trimmed = query.trim().toLowerCase()
  return (current || []).filter((item) => item.toLowerCase() !== trimmed)
}

/**
 * The article navigation keys: ArrowUp/Down, J/K, Home/End, Enter and M.
 *
 * One implementation shared by this list (all list layouts) and App
 * (one-panel, where the list is unmounted but the shortcuts announced by
 * the welcome lounge and onboarding must still work). The suite shortcut
 * diagnostics flag a chord claimed by two handler sites and only scan
 * this file (not hooks), so the hook lives here and App imports it.
 * Delete stays optional: its confirm-and-advance flow belongs to the
 * list and is not wired in one-panel.
 */
interface ArticleKeyboardNavOptions {
  enabled: boolean
  isTrash: boolean
  confirmOpen: boolean
  searchAreaRef?: React.RefObject<HTMLElement | null>
  onDelete?: (id: string) => void
}

// eslint-disable-next-line react-refresh/only-export-components -- the shortcut diagnostics only scan this file for handlers, so the shared hook lives here
export function useArticleKeyboardNav({
  enabled,
  isTrash,
  confirmOpen,
  searchAreaRef,
  onDelete
}: ArticleKeyboardNavOptions): void {
  useEffect(() => {
    if (!enabled) return

    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false
      return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
    }

    const selectByIndex = (index: number): void => {
      const list = useArticlesStore.getState().articles
      const next = list[index]
      if (!next) return
      useUIStore.getState().selectArticle(next.id)
    }

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return
      if (useUIStore.getState().activePanel) return
      if (useUIStore.getState().topbarMenuOpen) return
      if (confirmOpen) return
      // Any dialog or transient layer (also the sidebar's) owns the keyboard
      // while it is open: swallowing Enter here would cancel the focused
      // button's activation.
      if (
        document.querySelector(
          '[data-dialog-open], .confirm-dialog-overlay, [data-text-context-menu], .selection-flyout, .article-tabs-dropdown'
        )
      )
        return

      // An open context menu owns its keys (arrows, Enter, Escape) while
      // focus is inside it; the capture handler must not steal ArrowDown
      // from the menu to move the article selection (CFE-KB-002).
      if (e.target instanceof Element && e.target.closest('[role="menu"]')) return

      if (isEditableTarget(e.target)) {
        if (e.key === 'ArrowDown') {
          ;(e.target as HTMLElement).blur()
          selectByIndex(0)
        }
        return
      }
      if (e.target instanceof Node && searchAreaRef?.current?.contains(e.target)) return

      if (e.key === 'Delete' && onDelete) {
        if (e.repeat) return
        const id = useUIStore.getState().selectedArticleId
        if (!id) return
        e.preventDefault()
        e.stopPropagation()
        onDelete(id)
        return
      }

      const keyLower = e.key.toLowerCase()

      // Toggle read / unread with M
      if (keyLower === 'm') {
        if (e.repeat) return
        const selected = useUIStore.getState().selectedArticleId
        const list = useArticlesStore.getState().articles
        if (list.length === 0) return
        const targetId = selected || list[0]?.id
        if (!targetId) return
        const article = list.find((a) => a.id === targetId)
        if (!article) return

        e.preventDefault()
        e.stopPropagation()
        void useArticlesStore.getState().markRead(targetId, !article.read)
        return
      }

      // Open / focus reading with Enter
      if (e.key === 'Enter') {
        if (e.repeat) return
        // A focused real button, link, tab or role=button control activates
        // natively (or via its own handler) on Enter; swallowing it here
        // (capture phase) would break every toolbar, dropdown, sidebar item
        // and welcome card in the app. Article rows are role=option divs, so
        // their Enter path below is unaffected.
        if (
          e.target instanceof Element &&
          e.target.closest('button, a[href], [role="tab"], [role="button"]')
        )
          return
        const list = useArticlesStore.getState().articles
        if (list.length === 0) return

        e.preventDefault()
        e.stopPropagation()

        const selected = useUIStore.getState().selectedArticleId
        if (!selected) {
          selectByIndex(0)
          return
        }

        const article = list.find((a) => a.id === selected)
        if (article && !article.read && !isTrash) {
          void useArticlesStore.getState().markRead(selected, true)
        }
        // .viewer-content carries tabIndex={-1}; the .article-viewer wrapper
        // comes first in document order, so querying all three at once would
        // focus the unfocusable wrapper and never move focus (CFE-KB-001).
        const reader =
          document.querySelector<HTMLElement>('.viewer-content') ??
          document.querySelector<HTMLElement>('.reader-pane, .article-viewer')
        reader?.focus?.()
        return
      }

      const isNext = e.key === 'ArrowDown' || keyLower === 'j'
      const isPrev = e.key === 'ArrowUp' || keyLower === 'k'

      if (isNext || isPrev || e.key === 'Home' || e.key === 'End') {
        // The tab strip owns its arrow/Home/End focus movement.
        if (e.target instanceof Element && e.target.closest('[role="tablist"]')) return
        const list = useArticlesStore.getState().articles
        if (list.length === 0) return

        e.preventDefault()
        e.stopPropagation()

        // Home → first article, End → last preloaded article
        if (e.key === 'Home') {
          selectByIndex(0)
          return
        }
        if (e.key === 'End') {
          selectByIndex(list.length - 1)
          return
        }

        const selected = useUIStore.getState().selectedArticleId
        const idx = selected ? list.findIndex((a) => a.id === selected) : -1
        if (idx < 0) {
          selectByIndex(0)
          return
        }
        const nextIdx = isNext ? idx + 1 : idx - 1
        if (nextIdx < 0) return
        if (nextIdx >= list.length) {
          void useArticlesStore.getState().loadMore()
          return
        }
        selectByIndex(nextIdx)
      }
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [enabled, isTrash, confirmOpen, searchAreaRef, onDelete])
}

const ArticleList = memo(function ArticleList(): JSX.Element {
  const {
    articles,
    totalCount,
    incomingCount,
    applyIncomingArticles,
    refresh: refreshArticles,
    loading,
    loadingMore,
    loadMore,
    deleteArticle,
    deleteAllFilteredArticles,
    restoreArticle,
    purgeArticle,
    emptyTrash,
    removeArticleFromList,
    markRead,
    pinArticle
  } = useArticlesStore()
  const {
    selectedArticleId,
    selectedFeedId,
    unreadOnly,
    readOnly,
    search,
    selectArticle,
    setUnreadOnly,
    setReadOnly,
    setSearch,
    isFetching,
    pendingFeedId,
    quickFilter,
    setQuickFilter
  } = useUIStore()
  const [ctx, setCtx] = React.useState<{ x: number; y: number; id: string } | null>(null)
  const ctxMenuRef = React.useRef<HTMLDivElement>(null)
  useContextMenuKeyboard({
    isOpen: Boolean(ctx),
    containerRef: ctxMenuRef,
    onClose: () => setCtx(null)
  })
  const [windowFocused, setWindowFocused] = useState(() =>
    typeof document !== 'undefined' ? document.hasFocus() : true
  )
  const {
    feeds,
    folders,
    unreadCounts,
    loading: feedsLoading,
    loadAll,
    fetchAll,
    fetchFeed,
    fetchFolder
  } = useFeedsStore()
  const { settings, togglePolling, update } = useSettingsStore()
  const { t, language } = useTranslation()
  const [searchInput, setSearchInput] = useState(search)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [importingOpml, setImportingOpml] = useState(false)
  const [opmlMessage, setOpmlMessage] = useState('')
  const parentRef = useRef<HTMLDivElement>(null)
  const searchAreaRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const searchRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const historyTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const prevSelectedId = useRef<string | null>(null)
  const { confirm, confirmState, handleConfirm, handleCancel } = useConfirm()

  // Keep local search input synchronized when store's search resets (e.g. on feed switch)
  useEffect(() => {
    setSearchInput((value) => (value.trim() === search ? value : search))
  }, [search])

  useEffect(() => {
    setSearchInput(useUIStore.getState().search)
    setHistoryOpen(false)
    return () => {
      clearTimeout(searchRef.current)
      clearTimeout(historyTimerRef.current)
    }
  }, [selectedFeedId])

  // Auto-remove articles that no longer match the active read-state filter
  // when moving to the next article.
  // Read latest articles from the store so this does not re-fire on every list mutation.
  useEffect(() => {
    if (
      (unreadOnly || readOnly) &&
      prevSelectedId.current &&
      prevSelectedId.current !== selectedArticleId
    ) {
      const prevId = prevSelectedId.current
      const art = useArticlesStore.getState().articles.find((a) => a.id === prevId)
      if (art && ((unreadOnly && art.read) || (readOnly && !art.read))) {
        removeArticleFromList(prevId)
      }
    }
    prevSelectedId.current = selectedArticleId
  }, [selectedArticleId, unreadOnly, readOnly, removeArticleFromList])

  const isTrash = selectedFeedId === 'trash'
  const isStarredView = selectedFeedId === 'starred'
  const lastPinnedIndex = React.useMemo(() => {
    if (!isStarredView) return -1
    let last = -1
    for (let i = 0; i < articles.length; i++) {
      if (articles[i]?.pinnedAt != null) last = i
    }
    return last >= 0 && last < articles.length - 1 ? last : -1
  }, [isStarredView, articles])

  const deleteArticleAndAdvance = useCallback(
    async (id: string) => {
      const list = useArticlesStore.getState().articles
      const selected = useUIStore.getState().selectedArticleId
      const idx = list.findIndex((a) => a.id === id)
      if (idx < 0) return
      if (isTrash) {
        const article = list[idx]
        const confirmed = await confirm({
          title: t.articleList.dialogs.deletePermanentlyTitle,
          message: t.articleList.dialogs.deletePermanentlyMsg.replace('{title}', article.title),
          confirmText: t.articleList.dialogs.deletePermanentlyBtn,
          cancelText: t.sidebar.cancel,
          variant: 'danger'
        })
        if (!confirmed) return
      }
      const nextId = selected === id ? (list[idx + 1]?.id ?? list[idx - 1]?.id ?? null) : undefined
      useTabsStore.getState().closeTab(id)
      void (isTrash ? purgeArticle(id) : deleteArticle(id))
      if (selected === id) useUIStore.getState().selectArticle(nextId ?? null)
    },
    [confirm, deleteArticle, isTrash, purgeArticle, t]
  )

  const restoreArticleAndAdvance = useCallback(
    (id: string) => {
      const list = useArticlesStore.getState().articles
      const selected = useUIStore.getState().selectedArticleId
      const idx = list.findIndex((a) => a.id === id)
      if (idx < 0) return
      const nextId = selected === id ? (list[idx + 1]?.id ?? list[idx - 1]?.id ?? null) : undefined
      void restoreArticle(id)
      if (selected === id) useUIStore.getState().selectArticle(nextId ?? null)
    },
    [restoreArticle]
  )

  const selectedFeed = feeds.find((f) => f.id === selectedFeedId)
  const selectedFolder = selectedFeedId?.startsWith('folder:')
    ? folders.find((folder) => folder.id === selectedFeedId.slice('folder:'.length))
    : undefined
  const isLoadingNewFeed =
    Boolean(pendingFeedId) && pendingFeedId === selectedFeedId && articles.length === 0
  const isEmptyLibrary = !feedsLoading && feeds.length === 0 && selectedFeedId === null
  const isAllArticles = selectedFeedId === null && !unreadOnly && !readOnly
  const isUnreadArticles = selectedFeedId === null && unreadOnly
  const isReadArticles = selectedFeedId === null && readOnly

  const isYouTubeFeed = Boolean(
    selectedFeed &&
    (selectedFeed.url.includes('youtube.com') || selectedFeed.link?.includes('youtube.com'))
  )
  const isRedditFeed = Boolean(
    selectedFeed &&
    (selectedFeed.url.includes('reddit.com') || selectedFeed.link?.includes('reddit.com'))
  )
  const hasFeedError = Boolean(selectedFeed && selectedFeed.errorCount > 0)
  const hasActiveFilters = Boolean(
    search.trim() || (quickFilter && quickFilter !== 'all') || unreadOnly || readOnly
  )

  const handleClearFilters = useCallback(() => {
    setSearch('')
    setSearchInput('')
    setQuickFilter('all')
    setUnreadOnly(false)
    setReadOnly(false)
  }, [setSearch, setQuickFilter, setUnreadOnly, setReadOnly])

  const handleImportOpml = useCallback(async (): Promise<void> => {
    setImportingOpml(true)
    setOpmlMessage('')
    try {
      const result = await window.api.importOpml()
      if (result.canceled) return

      await loadAll()
      setOpmlMessage(`✓ ${result.added} ${t.sidebar.feedsAdded}`)
      setTimeout(() => setOpmlMessage(''), 3000)
    } catch (error) {
      console.error('[Feeds] OPML import failed:', error)
      setOpmlMessage(t.sidebar.importFailed)
      setTimeout(() => setOpmlMessage(''), 3000)
    } finally {
      setImportingOpml(false)
    }
  }, [loadAll, t])

  const title =
    selectedFeedId === 'starred'
      ? t.articleList.favorites
      : isTrash
        ? t.articleList.trash
        : isUnreadArticles
          ? t.articleList.unreadArticles
          : isReadArticles
            ? t.articleList.readArticles
            : selectedFeed?.title || t.articleList.allFeeds
  const badgeScopeName =
    selectedFeed?.title ||
    selectedFolder?.name ||
    (isTrash
      ? t.articleList.trash
      : selectedFeedId === 'starred'
        ? t.articleList.favorites
        : t.articleList.allFeeds)
  const updatesHeldBack =
    settings.pollingEnabled && Boolean(settings.pollOnlyWhenUnfocused) && windowFocused
  const monitoringTooltip = !settings.pollingEnabled
    ? t.articleList.monitoringPaused
    : updatesHeldBack
      ? t.articleList.monitoringHeld
      : t.articleList.monitoringActive

  const handleRefresh = useCallback(async (): Promise<void> => {
    useUIStore.setState({ isFetching: true })
    try {
      if (selectedFolder) {
        await fetchFolder(selectedFolder.id)
      } else if (selectedFeed) {
        await fetchFeed(selectedFeed.id)
      } else {
        await fetchAll()
      }
      await refreshArticles()
    } finally {
      setTimeout(() => useUIStore.setState({ isFetching: false }), 800)
    }
  }, [selectedFolder, selectedFeed, fetchFolder, fetchFeed, fetchAll, refreshArticles])

  const refreshTooltip = React.useMemo(() => {
    if (selectedFolder) {
      return t.articleList.refreshFolder.replace('{folder}', selectedFolder.name)
    }
    if (selectedFeed) {
      return t.articleList.refreshFeed.replace('{feed}', selectedFeed.title)
    }
    return t.articleList.refreshAllFeeds || t.topBar.refreshAll
  }, [selectedFolder, selectedFeed, t])

  const unreadDisplayCount = React.useMemo(() => {
    if (selectedFeedId === 'starred' || isTrash) return totalCount
    if (selectedFeedId === null) {
      return Object.entries(unreadCounts)
        .filter(([k]) => k !== 'starred' && k !== 'all')
        .reduce((a, [, b]) => a + b, 0)
    }
    if (selectedFeedId.startsWith('folder:')) {
      const folderId = selectedFeedId.split(':')[1]
      const folderFeeds = feeds.filter((f) => f.folderId === folderId)
      return folderFeeds.reduce((sum, f) => sum + (unreadCounts[f.id] || 0), 0)
    }
    return unreadCounts[selectedFeedId || ''] || 0
  }, [selectedFeedId, unreadCounts, totalCount, feeds, isTrash])

  // The badge is read-only information: filtering lives in the chips above
  // the list and in the sidebar smart feeds, so this no longer also toggles.
  const badgeTooltip = isTrash
    ? t.articleList.showingFilter.replace('{filter}', badgeScopeName)
    : `${formatNum(unreadDisplayCount)} ${t.sidebar.unreadCount} · ${formatNum(Math.max(0, totalCount - unreadDisplayCount))} ${plural(pluralFamily(t.sidebar, 'readCount'), Math.max(0, totalCount - unreadDisplayCount), language)}`

  const viewingFolderId = selectedFeedId?.startsWith('folder:')
    ? selectedFeedId.slice('folder:'.length)
    : null
  const folderNameByFeedId = React.useMemo(() => {
    const folderNameById = new Map(folders.map((folder) => [folder.id, folder.name]))
    const map = new Map<string, string>()
    for (const feed of feeds) {
      if (!feed.folderId || feed.folderId === viewingFolderId) continue
      const name = folderNameById.get(feed.folderId)
      if (name) map.set(feed.id, name)
    }
    return map
  }, [feeds, folders, viewingFolderId])

  const ITEM_H = 120
  const ITEM_H_WITH_THUMB = 230

  const measuredHeightsRef = useRef<Map<string, number>>(new Map())

  const getItemKey = useCallback(
    (index: number) => articles[index]?.id ?? String(index),
    [articles]
  )

  const estimateSize = useCallback(
    (index: number) => {
      const article = articles[index]
      if (!article) return ITEM_H
      const cached = measuredHeightsRef.current.get(article.id)
      if (cached != null) return cached
      if (article.thumbnail && settings.showArticleThumbnails) return ITEM_H_WITH_THUMB
      return ITEM_H
    },
    [articles, settings.showArticleThumbnails]
  )

  // TanStack Virtual returns helpers the React Compiler cannot memoize; the
  // virtualizer stays local to this render and its rows are not memoized.
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: articles.length,
    getScrollElement: () => parentRef.current,
    getItemKey,
    estimateSize,
    overscan: 8,
    // Never persist a 0px row. Hidden Electron windows can layout at height 0;
    // protect against zero measurements corrupting the item heights.
    measureElement: (element) => {
      const height = element.getBoundingClientRect().height
      const index = Number(element.getAttribute('data-index'))
      const article = Number.isFinite(index) ? articles[index] : undefined

      if (height > 1) {
        const rounded = Math.round(height)
        if (article) measuredHeightsRef.current.set(article.id, rounded)
        return rounded
      }

      const cached = article ? measuredHeightsRef.current.get(article.id) : undefined
      if (cached != null) return cached
      if (article?.thumbnail && settings.showArticleThumbnails) return ITEM_H_WITH_THUMB
      return ITEM_H
    }
  })

  useEffect(() => {
    const handleFocusChange = (): void => {
      setWindowFocused(document.hasFocus())
    }
    const handleFocus = (): void => {
      setWindowFocused(true)
    }
    const handleBlur = (): void => {
      setWindowFocused(false)
    }
    window.addEventListener('focus', handleFocus)
    window.addEventListener('blur', handleBlur)
    document.addEventListener('visibilitychange', handleFocusChange)
    window.addEventListener('resize', handleFocusChange)
    const unsubShown = window.api.onWindowShown(() => {
      setWindowFocused(document.hasFocus())
    })
    const unsubHidden = window.api.onWindowHidden(() => setWindowFocused(false))
    return () => {
      window.removeEventListener('focus', handleFocus)
      window.removeEventListener('blur', handleBlur)
      document.removeEventListener('visibilitychange', handleFocusChange)
      window.removeEventListener('resize', handleFocusChange)
      unsubShown()
      unsubHidden()
    }
  }, [])

  // Keep keyboard/context-menu navigation visible when the selected article changes.
  // Only scroll when selectedArticleId changes to a new ID, NOT on background data refreshes!
  const prevSelectedRef = useRef<string | null>(null)
  useEffect(() => {
    if (!selectedArticleId || loading) {
      prevSelectedRef.current = selectedArticleId
      return
    }
    if (prevSelectedRef.current === selectedArticleId) return
    prevSelectedRef.current = selectedArticleId

    const index = articles.findIndex((article) => article.id === selectedArticleId)
    if (index < 0) return

    const scrollElement = parentRef.current
    if (!scrollElement) return

    const item = rowVirtualizer.getVirtualItems().find((virtualItem) => virtualItem.index === index)
    const viewportTop = scrollElement.scrollTop
    const viewportBottom = viewportTop + scrollElement.clientHeight
    if (!item || item.start < viewportTop || item.end > viewportBottom) {
      rowVirtualizer.scrollToIndex(index, { align: 'auto' })
    }
  }, [articles, loading, rowVirtualizer, selectedArticleId])

  // Count of articles below the current viewport, and whether to offer "back to top".
  const [belowCount, setBelowCount] = useState(0)
  const [showScrollTop, setShowScrollTop] = useState(false)
  const rafRef = useRef<number | undefined>(undefined)
  const prevTopRef = useRef(0)

  const computeScrollState = useCallback(() => {
    const el = parentRef.current
    if (!el) return
    const bottom = el.scrollTop + el.clientHeight
    let lastVisible = -1
    for (const it of rowVirtualizer.getVirtualItems()) {
      if (it.start < bottom) lastVisible = Math.max(lastVisible, it.index)
    }
    setBelowCount(lastVisible < 0 ? 0 : Math.max(0, totalCount - (lastVisible + 1)))
    setShowScrollTop(el.scrollTop > 400)
    // Arriving at the top by scrolling counts as having seen the pending
    // incoming articles: apply them in place so they appear where the user
    // is looking. A reader already parked at the top keeps the pill (and an
    // undisturbed reading position) until they click it or scroll away and
    // back.
    const arrivedAtTop = prevTopRef.current > 4 && el.scrollTop <= 4
    prevTopRef.current = el.scrollTop
    if (incomingCount > 0 && arrivedAtTop) {
      void applyIncomingArticles()
    }
  }, [rowVirtualizer, totalCount, incomingCount, applyIncomingArticles])

  const handleListScroll = useCallback(() => {
    if (rafRef.current != null) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = undefined
      computeScrollState()
    })
  }, [computeScrollState])

  const scrollToTop = useCallback(() => {
    parentRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const handleApplyIncoming = useCallback(async () => {
    scrollToTop()
    await applyIncomingArticles()
  }, [applyIncomingArticles, scrollToTop])

  const pillLabel = plural(pluralFamily(t.articleList, 'newArticlesPill'), incomingCount, language)

  // Recompute when the dataset changes (feed switch, load-more, filter) — not per render.
  useEffect(() => {
    computeScrollState()
  }, [totalCount, articles.length, loading, computeScrollState])
  useEffect(
    () => () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current)
    },
    []
  )

  const virtualItems = rowVirtualizer.getVirtualItems()
  const firstVisibleIndex = rowVirtualizer.range?.startIndex
  const lastVisibleIndex = rowVirtualizer.range?.endIndex
  const thumbnailAttempts = useRef(new Set<string>())
  const [resolvingThumbnails, setResolvingThumbnails] = useState(false)

  useEffect(() => {
    if (
      !settings.showArticleThumbnails ||
      !windowFocused ||
      isTrash ||
      resolvingThumbnails ||
      firstVisibleIndex === undefined ||
      lastVisibleIndex === undefined
    )
      return

    const ids = articles
      .slice(firstVisibleIndex, lastVisibleIndex + 1)
      .filter(
        (article) =>
          !article.thumbnail && !article.deletedAt && !thumbnailAttempts.current.has(article.id)
      )
      .slice(0, 4)
      .map((article) => article.id)
    if (!ids.length) return

    const timer = setTimeout(() => {
      ids.forEach((id) => thumbnailAttempts.current.add(id))
      setResolvingThumbnails(true)
      void window.api
        .resolveArticleThumbnails(ids)
        .then((resolved) => {
          if (!resolved.length) return
          const thumbnails = new Map(resolved.map(({ id, thumbnail }) => [id, thumbnail]))
          useArticlesStore.setState((state) => ({
            articles: state.articles.map((article) => {
              const thumbnail = thumbnails.get(article.id)
              return thumbnail && !article.thumbnail && !article.deletedAt
                ? { ...article, thumbnail }
                : article
            })
          }))
        })
        .catch((error) => console.error('[Articles] Failed to resolve thumbnails:', error))
        .finally(() => setResolvingThumbnails(false))
    }, 220)
    return () => clearTimeout(timer)
  }, [
    articles,
    firstVisibleIndex,
    isTrash,
    lastVisibleIndex,
    resolvingThumbnails,
    settings.showArticleThumbnails,
    windowFocused
  ])

  const lastVirtualIndex =
    virtualItems.length > 0 ? virtualItems[virtualItems.length - 1].index : -1

  // Trigger loadMore only when reaching the end of the loaded articles list.
  useEffect(() => {
    if (
      lastVirtualIndex >= 0 &&
      lastVirtualIndex >= articles.length - 10 &&
      totalCount > articles.length
    ) {
      loadMore()
    }
  }, [lastVirtualIndex, articles.length, totalCount, loadMore])

  const commitSearchHistory = useCallback(
    (query: string) => {
      if (historyTimerRef.current) clearTimeout(historyTimerRef.current)
      const trimmed = query.trim()
      if (!trimmed) return
      const current = useSettingsStore.getState().settings.recentSearches || []
      const updated = recordRecentSearch(current, trimmed)
      update({ recentSearches: updated })
    },
    [update]
  )

  const scheduleSearchHistory = useCallback(
    (query: string) => {
      if (historyTimerRef.current) clearTimeout(historyTimerRef.current)
      const trimmed = query.trim()
      if (trimmed.length >= 2) {
        historyTimerRef.current = setTimeout(() => {
          commitSearchHistory(trimmed)
        }, 750)
      }
    },
    [commitSearchHistory]
  )

  const handleSearch = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value
      setSearchInput(val)
      setHistoryOpen(false)
      clearTimeout(searchRef.current)
      clearTimeout(historyTimerRef.current)
      if (settings.instantSearch !== false) {
        searchRef.current = setTimeout(() => {
          setSearch(val.trim())
          scheduleSearchHistory(val)
        }, 300)
      } else if (val === '') {
        // Clearing resets search even when instantSearch is disabled
        setSearch('')
      }
    },
    [setSearch, settings.instantSearch, scheduleSearchHistory]
  )

  const openSearchHistory = useCallback(() => {
    window.dispatchEvent(
      new CustomEvent('cyberfeeds:close-context-menus', { detail: 'articleList' })
    )
    setCtx(null)
    setHistoryOpen(true)
  }, [])

  useEffect(() => {
    window.addEventListener('cyberfeeds:open-search-history', openSearchHistory)
    return () => window.removeEventListener('cyberfeeds:open-search-history', openSearchHistory)
  }, [openSearchHistory])

  const submitSearch = useCallback(
    (query: string) => {
      clearTimeout(searchRef.current)
      const term = query.trim()
      setSearchInput(term)
      setSearch(term)
      commitSearchHistory(term)
      setHistoryOpen(false)
    },
    [setSearch, commitSearchHistory]
  )

  const handleSearchKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        e.stopPropagation()
        submitSearch(searchInput)
      } else if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        if (historyOpen) {
          setHistoryOpen(false)
          return
        }
        clearTimeout(searchRef.current)
        if (historyTimerRef.current) clearTimeout(historyTimerRef.current)
        setSearchInput('')
        setSearch('')
        e.currentTarget.blur()
      } else if (e.key === 'ArrowDown' && (historyOpen || settings.recentSearches?.length)) {
        e.preventDefault()
        if (historyOpen) {
          searchAreaRef.current?.querySelector<HTMLButtonElement>('[data-recent-search]')?.focus()
        } else {
          openSearchHistory()
        }
      }
    },
    [searchInput, setSearch, submitSearch, historyOpen, settings.recentSearches, openSearchHistory]
  )

  const handleClearSearch = useCallback(() => {
    clearTimeout(searchRef.current)
    if (historyTimerRef.current) clearTimeout(historyTimerRef.current)
    setSearchInput('')
    setSearch('')
    setHistoryOpen(false)
  }, [setSearch])

  useEffect(() => {
    const handleUp = (e: MouseEvent): void => {
      setCtx(null)
      if (e.target instanceof Node && !searchAreaRef.current?.contains(e.target))
        setHistoryOpen(false)
    }
    const handleOtherMenu = (e: Event): void => {
      if ((e as CustomEvent<string>).detail !== 'articleList') {
        setCtx(null)
        setHistoryOpen(false)
      }
    }
    window.addEventListener('click', handleUp)
    window.addEventListener('cyberfeeds:close-context-menus', handleOtherMenu)
    return () => {
      window.removeEventListener('click', handleUp)
      window.removeEventListener('cyberfeeds:close-context-menus', handleOtherMenu)
    }
  }, [])

  useArticleKeyboardNav({
    enabled: true,
    isTrash,
    confirmOpen: confirmState.isOpen,
    searchAreaRef,
    onDelete: deleteArticleAndAdvance
  })

  return (
    <div className="article-list-pane" onContextMenu={(e) => e.preventDefault()}>
      {/* Header */}
      <div className="article-list-header">
        <div style={{ flex: 1, display: 'flex', alignItems: 'flex-start', minWidth: 0 }}>
          {selectedFeedId === 'starred' ? (
            <Star size={16} fill="var(--star)" color="var(--star)" style={{ marginRight: 4 }} />
          ) : isTrash ? (
            <Trash2 size={16} color="var(--accent)" style={{ marginRight: 4 }} />
          ) : isUnreadArticles ? (
            <Mail size={16} color="var(--accent)" style={{ marginRight: 4 }} />
          ) : isReadArticles ? (
            <MailOpen size={16} color="var(--accent)" style={{ marginRight: 4 }} />
          ) : isAllArticles ? (
            <Library size={16} color="var(--accent)" style={{ marginRight: 4 }} />
          ) : (
            selectedFeed?.icon && (
              <FeedFavicon icon={selectedFeed.icon} title={selectedFeed.title} size={16} />
            )
          )}
          <h2
            onMouseEnter={(e) => {
              const el = e.currentTarget
              if (el.scrollWidth > el.clientWidth) el.title = title
              else el.removeAttribute('title')
            }}
            style={{
              marginLeft:
                selectedFeedId === 'starred' ||
                isTrash ||
                isUnreadArticles ||
                isReadArticles ||
                isAllArticles ||
                selectedFeed?.icon
                  ? 4
                  : 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {title}
          </h2>
          <Tooltip label={monitoringTooltip} placement="bottom">
            <span
              aria-label={monitoringTooltip}
              style={{
                width: 7,
                height: 7,
                marginTop: 3,
                marginLeft: 8,
                borderRadius: '50%',
                background: !settings.pollingEnabled
                  ? '#444'
                  : updatesHeldBack
                    ? 'color-mix(in srgb, var(--accent) 42%, #555)'
                    : 'var(--accent)',
                boxShadow:
                  settings.pollingEnabled && !updatesHeldBack ? '0 0 6px var(--accent)' : 'none',
                animation:
                  settings.pollingEnabled && !updatesHeldBack ? 'pulse 2s infinite' : 'none',
                flexShrink: 0
              }}
            />
          </Tooltip>
        </div>
      </div>

      {/* Search & Actions Row */}
      <div
        style={{
          padding: '6px 10px',
          borderBottom: '1px solid var(--border-muted)',
          display: 'flex',
          alignItems: 'center',
          gap: 10
        }}
      >
        <div
          ref={searchAreaRef}
          data-article-search-area
          style={{ position: 'relative', flex: 1 }}
          onBlur={(e) => {
            if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setHistoryOpen(false)
          }}
          onKeyDown={(e) => {
            if (!historyOpen) return
            if (e.key === 'Escape') {
              e.preventDefault()
              searchInputRef.current?.focus()
              setHistoryOpen(false)
            } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              const choices = Array.from(
                e.currentTarget.querySelectorAll<HTMLButtonElement>('[data-recent-search]')
              )
              const index = choices.findIndex((choice) => choice === e.target)
              if (index < 0) return
              e.preventDefault()
              if (e.key === 'ArrowUp' && index === 0) searchInputRef.current?.focus()
              else choices[index + (e.key === 'ArrowDown' ? 1 : -1)]?.focus()
            }
          }}
        >
          <Tooltip
            label={
              settings.instantSearch
                ? t.articleList.searchTooltipInstant
                : t.articleList.searchTooltipEnter
            }
            placement="bottom"
          >
            <button
              type="button"
              aria-label={
                settings.instantSearch
                  ? t.articleList.searchTooltipInstant
                  : t.articleList.searchTooltipEnter
              }
              style={{
                position: 'absolute',
                left: 4,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 28,
                height: 28,
                padding: 0,
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                zIndex: 2
              }}
              onClick={() => submitSearch(searchInput)}
            >
              <Search size={13} />
            </button>
          </Tooltip>
          <input
            ref={searchInputRef}
            className="search-input"
            data-article-search="true"
            aria-label={
              settings.instantSearch === false
                ? t.articleList.searchPlaceholderEnter
                : t.articleList.searchPlaceholder
            }
            style={{
              paddingLeft: 28,
              paddingRight: searchInput ? 30 : 10,
              width: '100%'
            }}
            placeholder={
              settings.instantSearch === false
                ? t.articleList.searchPlaceholderEnter
                : t.articleList.searchPlaceholder
            }
            value={searchInput}
            onFocus={openSearchHistory}
            onClick={() => {
              if (!historyOpen) openSearchHistory()
            }}
            onChange={handleSearch}
            onKeyDown={handleSearchKeyDown}
          />
          <div
            style={{
              position: 'absolute',
              right: 5,
              top: '50%',
              transform: 'translateY(-50%)',
              display: 'flex',
              alignItems: 'center',
              gap: 2,
              zIndex: 3
            }}
          >
            {searchInput ? (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleClearSearch}
                style={{
                  padding: 0,
                  width: 18,
                  height: 18,
                  minWidth: 18,
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '50%'
                }}
                aria-label={t.articleViewer.clearSearch}
              >
                <X size={12} />
              </button>
            ) : null}
          </div>

          {historyOpen && (
            <div
              id="article-search-history"
              className="ctx-menu search-history-dropdown"
              style={{
                position: 'absolute',
                top: 'calc(100% + 4px)',
                left: 0,
                right: 0,
                minWidth: 220,
                maxHeight: 280,
                overflowY: 'auto',
                zIndex: 'var(--z-context)'
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                style={{
                  padding: '5px 8px 3px',
                  fontSize: 10,
                  fontWeight: 600,
                  color: 'var(--text-muted)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  userSelect: 'none'
                }}
              >
                <span>{t.articleList.recentSearches}</span>
                {(settings.recentSearches || []).length > 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{
                      padding: 0,
                      color: 'var(--text-muted)',
                      fontSize: 10,
                      fontWeight: 500,
                      textTransform: 'none'
                    }}
                    onClick={() => {
                      clearTimeout(historyTimerRef.current)
                      searchInputRef.current?.focus()
                      update({ recentSearches: [] })
                    }}
                  >
                    {t.articleList.clearSearchHistory}
                  </button>
                )}
              </div>

              {(settings.recentSearches || []).length === 0 ? (
                <div
                  style={{
                    padding: '10px 8px',
                    fontSize: 12,
                    color: 'var(--text-muted)',
                    textAlign: 'center',
                    userSelect: 'none'
                  }}
                >
                  {t.articleList.noRecentSearches}
                </div>
              ) : (
                (settings.recentSearches || []).map((query) => (
                  <div
                    key={query}
                    className="ctx-item"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0 8px',
                      minHeight: 28
                    }}
                  >
                    <button
                      type="button"
                      data-recent-search
                      className="btn btn-ghost"
                      style={{
                        justifyContent: 'flex-start',
                        padding: 0,
                        color: 'inherit',
                        minWidth: 0,
                        gap: 8,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        flex: 1
                      }}
                      onClick={() => {
                        searchInputRef.current?.focus()
                        submitSearch(query)
                      }}
                    >
                      <History size={12} style={{ flexShrink: 0 }} />
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {query}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{
                        padding: 0,
                        height: 18,
                        width: 18,
                        minWidth: 18,
                        opacity: 0.6,
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--text-muted)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: 3
                      }}
                      onClick={(e) => {
                        e.stopPropagation()
                        const updated = removeRecentSearch(settings.recentSearches, query)
                        update({ recentSearches: updated })
                      }}
                      title={t.articleList.deleteSearchHistoryItem}
                      aria-label={t.articleList.deleteSearchHistoryItem}
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <Tooltip label={badgeTooltip} placement="bottom">
          <span
            className="cyber-badge no-brackets article-filter-badge is-static"
            style={{
              userSelect: 'none',
              display: 'flex',
              alignItems: 'center',
              flexShrink: 0,
              padding: '3px 8px',
              height: 24,
              color: unreadOnly || readOnly ? 'var(--accent)' : undefined,
              background: unreadOnly || readOnly ? 'var(--accent-subtle)' : undefined,
              border:
                unreadOnly || readOnly
                  ? '1px solid color-mix(in srgb, var(--accent) 35%, transparent)'
                  : '1px solid transparent'
            }}
          >
            <span style={{ opacity: 0.8 }}>
              [
              {unreadOnly || readOnly
                ? formatNum(totalCount)
                : `${formatNum(unreadDisplayCount)} / ${formatNum(totalCount)}`}
              ]
            </span>
          </span>
        </Tooltip>

        <Tooltip label={refreshTooltip} placement="bottom">
          <button
            className="btn btn-ghost btn-icon"
            onClick={handleRefresh}
            disabled={isFetching}
            aria-label={refreshTooltip}
            style={{ flexShrink: 0 }}
          >
            <RefreshCw
              size={14}
              className={isFetching ? 'spin-icon' : ''}
              style={isFetching ? { animation: 'spin 0.7s linear infinite' } : {}}
            />
          </button>
        </Tooltip>

        {isTrash && (
          <Tooltip label={t.articleList.emptyTrash} placement="bottom">
            <button
              className="btn btn-ghost btn-icon"
              onClick={async () => {
                if (totalCount === 0) return
                const confirmed = await confirm({
                  title: t.articleList.dialogs.emptyTrashTitle,
                  message: t.articleList.dialogs.emptyTrashMsg,
                  confirmText: t.articleList.dialogs.emptyTrashBtn,
                  cancelText: t.sidebar.cancel,
                  variant: 'danger'
                })
                if (confirmed) {
                  await emptyTrash()
                  selectArticle(null)
                }
              }}
              aria-label={t.articleList.emptyTrash}
              style={{ flexShrink: 0 }}
            >
              <Trash2 size={14} />
            </button>
          </Tooltip>
        )}

        <Tooltip
          label={
            settings.pollingEnabled
              ? t.articleList.pauseAutoUpdates
              : t.articleList.resumeAutoUpdates
          }
          placement="bottom"
        >
          <button
            className="btn btn-ghost btn-icon"
            onClick={() => togglePolling()}
            aria-label={
              settings.pollingEnabled
                ? t.articleList.pauseAutoUpdates
                : t.articleList.resumeAutoUpdates
            }
            style={{ flexShrink: 0 }}
          >
            {settings.pollingEnabled ? (
              <Pause size={14} />
            ) : (
              <Play size={14} style={{ color: '#50fa7b' }} />
            )}
          </button>
        </Tooltip>
      </div>

      {/* Quick Filter Chips Bar */}
      {!isTrash && (
        <div className="article-filter-chips-bar">
          <div className="article-filter-chips-track">
            <button
              type="button"
              className={`article-filter-chip ${quickFilter === 'all' && !unreadOnly && !readOnly ? 'active' : ''}`}
              onClick={() => {
                setUnreadOnly(false)
                setReadOnly(false)
                setQuickFilter('all')
              }}
            >
              {t.articleList.quickFilters.all}
            </button>
            <button
              type="button"
              className={`article-filter-chip ${quickFilter === 'unread' || unreadOnly ? 'active' : ''}`}
              onClick={() => {
                setReadOnly(false)
                if (quickFilter === 'unread' || unreadOnly) {
                  setUnreadOnly(false)
                  setQuickFilter('all')
                } else {
                  setUnreadOnly(true)
                  setQuickFilter('unread')
                }
              }}
            >
              {t.articleList.quickFilters.unread}
            </button>
            <button
              type="button"
              className={`article-filter-chip ${quickFilter === 'today' ? 'active' : ''}`}
              onClick={() => {
                setUnreadOnly(false)
                setReadOnly(false)
                setQuickFilter(quickFilter === 'today' ? 'all' : 'today')
              }}
            >
              <Clock size={11} />
              <span>{t.articleList.quickFilters.today}</span>
            </button>
            <button
              type="button"
              className={`article-filter-chip ${quickFilter === 'priority' ? 'active' : ''}`}
              onClick={() => {
                setUnreadOnly(false)
                setReadOnly(false)
                setQuickFilter(quickFilter === 'priority' ? 'all' : 'priority')
              }}
            >
              <Star size={11} />
              <span>{t.articleList.quickFilters.priority}</span>
            </button>
            <button
              type="button"
              className={`article-filter-chip ${quickFilter === 'video' ? 'active' : ''}`}
              onClick={() => {
                setUnreadOnly(false)
                setReadOnly(false)
                setQuickFilter(quickFilter === 'video' ? 'all' : 'video')
              }}
            >
              <Play size={11} />
              <span>{t.articleList.quickFilters.videos}</span>
            </button>
          </div>
        </div>
      )}

      {/* Scrollable list container with floating top pill */}
      <div
        style={{
          position: 'relative',
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {incomingCount > 0 && (
          <button
            type="button"
            className="new-articles-pill"
            onClick={handleApplyIncoming}
            aria-label={pillLabel}
          >
            <ArrowUp size={12} className="pill-arrow" />
            <span>{pillLabel}</span>
          </button>
        )}

        {/* Virtual list */}
        <div
          className="article-list-scroll"
          ref={parentRef}
          role="listbox"
          aria-label={t.articleList.listLabel}
          onScroll={handleListScroll}
        >
          {isEmptyLibrary ? (
            <div
              style={{
                minHeight: 300,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                padding: '40px 24px',
                textAlign: 'center',
                color: 'var(--text-muted)',
                fontSize: 13
              }}
            >
              <div
                style={{
                  width: 48,
                  height: 48,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 14,
                  color: 'var(--accent)',
                  background: '#0a1420',
                  border: '1px solid var(--accent)'
                }}
                aria-hidden="true"
              >
                <img src={logoPng} alt="" width={32} height={32} style={{ objectFit: 'contain' }} />
              </div>
              <div style={{ color: 'var(--text-primary)', fontSize: 17, fontWeight: 600 }}>
                {t.articleList.emptyLibraryTitle}
              </div>
              <div style={{ maxWidth: 320, lineHeight: 1.5 }}>
                {t.articleList.emptyLibraryDescription}
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                  marginTop: 6
                }}
              >
                <button
                  className="btn btn-primary"
                  onClick={() => useUIStore.getState().openPanel('addFeed')}
                >
                  <Plus size={14} />
                  {t.sidebar.addFeed}
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={handleImportOpml}
                  disabled={importingOpml}
                >
                  {importingOpml ? (
                    <div className="spinner" style={{ width: 14, height: 14 }} />
                  ) : (
                    <Download size={14} />
                  )}
                  {t.sidebar.importOpml}
                </button>
              </div>
              {opmlMessage && (
                <div
                  role="status"
                  aria-live="polite"
                  style={{ color: 'var(--text-secondary)', marginTop: 2 }}
                >
                  {opmlMessage}
                </div>
              )}
            </div>
          ) : loading || isLoadingNewFeed ? (
            <div className="feed-loading-state" role="status" aria-live="polite">
              <div className="feed-loading-orbit" aria-hidden="true">
                <div className="feed-loading-orbit-dot" />
              </div>
              <div className="feed-loading-label">
                {search ? t.articleList.searchingArticles : t.articleList.loadingFeed}
              </div>
              <div className="feed-loading-skeletons" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
            </div>
          ) : articles.length === 0 ? (
            <div className="article-list-status-wrap">
              {hasFeedError ? (
                <div className="article-list-status-card" role="status" aria-live="polite">
                  <div className="article-list-status-header">
                    <div className="article-list-status-icon issue">
                      <AlertTriangle size={17} />
                    </div>
                    <span className="article-list-status-label">
                      {t.articleList.statusCard.issueLabel}
                    </span>
                  </div>
                  <h3 className="article-list-status-title">
                    {t.articleList.statusCard.issueTitle}
                  </h3>
                  <p className="article-list-status-desc">
                    {isYouTubeFeed
                      ? t.articleList.statusCard.issueYouTubeDesc
                      : isRedditFeed
                        ? t.articleList.statusCard.issueRedditDesc
                        : t.articleList.statusCard.issueGenericDesc}
                  </p>
                  <div className="article-list-status-actions">
                    <button className="btn btn-secondary" onClick={handleRefresh}>
                      <RefreshCw size={13} />
                      {t.articleList.statusCard.retryBtn}
                    </button>
                  </div>
                </div>
              ) : isFetching || (Boolean(pendingFeedId) && pendingFeedId === selectedFeedId) ? (
                <div className="article-list-status-card" role="status" aria-live="polite">
                  <div className="article-list-status-header">
                    <div className="article-list-status-icon syncing">
                      <Sparkles size={17} />
                    </div>
                    <span className="article-list-status-label">
                      {t.articleList.statusCard.syncingLabel}
                    </span>
                  </div>
                  <h3 className="article-list-status-title">
                    {t.articleList.statusCard.syncingTitle}
                  </h3>
                  <p className="article-list-status-desc">
                    {isYouTubeFeed
                      ? t.articleList.statusCard.syncingYouTubeDesc
                      : isRedditFeed
                        ? t.articleList.statusCard.syncingRedditDesc
                        : t.articleList.statusCard.syncingDesc}
                  </p>
                  <div className="article-list-status-pulse" aria-hidden="true">
                    <div className="article-list-status-pulse-dot" />
                    <div className="article-list-status-pulse-bar" />
                  </div>
                </div>
              ) : hasActiveFilters ? (
                <div className="article-list-status-card" role="status" aria-live="polite">
                  <div className="article-list-status-header">
                    <div className="article-list-status-icon filter">
                      <Filter size={17} />
                    </div>
                    <span className="article-list-status-label">
                      {t.articleList.statusCard.filterLabel}
                    </span>
                  </div>
                  <h3 className="article-list-status-title">
                    {t.articleList.statusCard.filterTitle}
                  </h3>
                  <p className="article-list-status-desc">{t.articleList.statusCard.filterDesc}</p>
                  <div className="article-list-status-actions">
                    <button className="btn btn-secondary" onClick={handleClearFilters}>
                      <X size={13} />
                      {t.articleList.statusCard.clearFiltersBtn}
                    </button>
                  </div>
                </div>
              ) : isTrash ? (
                <div className="article-list-status-card" role="status" aria-live="polite">
                  <div className="article-list-status-header">
                    <div className="article-list-status-icon trash">
                      <Trash2 size={17} />
                    </div>
                    <span className="article-list-status-label">{t.articleList.trash}</span>
                  </div>
                  <h3 className="article-list-status-title">
                    {t.articleList.statusCard.emptyTrashTitle}
                  </h3>
                  <p className="article-list-status-desc">
                    {t.articleList.statusCard.emptyTrashDesc}
                  </p>
                </div>
              ) : selectedFeedId === 'starred' ? (
                <div className="article-list-status-card" role="status" aria-live="polite">
                  <div className="article-list-status-header">
                    <div className="article-list-status-icon starred">
                      <Star size={17} />
                    </div>
                    <span className="article-list-status-label">{t.sidebar.favorites}</span>
                  </div>
                  <h3 className="article-list-status-title">
                    {t.articleList.statusCard.emptyStarredTitle}
                  </h3>
                  <p className="article-list-status-desc">
                    {t.articleList.statusCard.emptyStarredDesc}
                  </p>
                </div>
              ) : (
                <div className="article-list-status-card" role="status" aria-live="polite">
                  <div className="article-list-status-header">
                    <div className="article-list-status-icon caught-up">
                      <CheckCircle2 size={17} />
                    </div>
                    <span className="article-list-status-label">
                      {t.articleList.statusCard.allCaughtUpLabel}
                    </span>
                  </div>
                  <h3 className="article-list-status-title">
                    {selectedFeed
                      ? selectedFeed.title
                      : selectedFolder
                        ? selectedFolder.name
                        : t.articleList.statusCard.allCaughtUpTitle}
                  </h3>
                  <p className="article-list-status-desc">
                    {isYouTubeFeed
                      ? t.articleList.statusCard.emptyYouTubeDesc
                      : isRedditFeed
                        ? t.articleList.statusCard.emptyRedditDesc
                        : t.articleList.statusCard.emptyDesc}
                  </p>
                  <div className="article-list-status-actions">
                    <button className="btn btn-secondary" onClick={handleRefresh}>
                      <RefreshCw size={13} />
                      {t.articleList.statusCard.checkNewBtn}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div
              className="article-virtual-inner"
              style={{ height: rowVirtualizer.getTotalSize() }}
            >
              {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                const article = articles[virtualRow.index]
                if (!article) return null
                return (
                  <ArticleItem
                    key={virtualRow.key}
                    article={article}
                    folderName={folderNameByFeedId.get(article.feedId)}
                    isTrash={isTrash}
                    isStarredView={isStarredView}
                    isLastPinned={virtualRow.index === lastPinnedIndex}
                    selected={selectedArticleId === article.id}
                    contextActive={ctx?.id === article.id}
                    onSelect={selectArticle}
                    onContextMenu={(e, id) => {
                      e.preventDefault()
                      focusMenuTrigger(e)
                      window.dispatchEvent(
                        new CustomEvent('cyberfeeds:close-context-menus', { detail: 'articleList' })
                      )
                      setCtx({ x: e.clientX, y: e.clientY, id })
                    }}
                    measureRef={rowVirtualizer.measureElement}
                    dataIndex={virtualRow.index}
                    style={{ transform: `translateY(${virtualRow.start}px)` }}
                  />
                )
              })}
            </div>
          )}
          {loadingMore && (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 12 }}>
              <div className="spinner" />
            </div>
          )}
        </div>
      </div>

      {/* Bottom fade overlay — elegant gradient when content exceeds the viewport */}
      {!loading && articles.length > 0 && belowCount > 0 && <div className="article-list-fade" />}

      {/* Floating "more below" indicator — mirrors the notifier popup pill */}
      {!loading && belowCount > 0 && (
        <div className="list-more-pill">
          {belowCount} {t.articleList.moreBelow}
        </div>
      )}

      {/* Back-to-top button — appears once scrolled down */}
      {!loading && showScrollTop && (
        <Tooltip label={t.articleList.backToTop} placement="bottom">
          <button
            className="scroll-top-fab"
            onClick={scrollToTop}
            aria-label={t.articleList.backToTop}
          >
            <ArrowUp size={16} />
          </button>
        </Tooltip>
      )}

      {ctx &&
        (() => {
          const article = articles.find((a) => a.id === ctx.id)
          return (
            <div
              className="ctx-menu"
              ref={ctxMenuRef}
              role="menu"
              style={{
                left: Math.max(8, Math.min(ctx.x, window.innerWidth - 228)),
                top: Math.max(8, Math.min(ctx.y, window.innerHeight - 260))
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {article && isTrash && (
                <>
                  <div
                    className="ctx-item"
                    onClick={() => {
                      restoreArticleAndAdvance(article.id)
                      setCtx(null)
                    }}
                  >
                    <RefreshCw size={14} />
                    {t.articleList.contextMenu.restoreArticle}
                  </div>
                  <div
                    className="ctx-item danger"
                    onClick={() => {
                      deleteArticleAndAdvance(article.id)
                      setCtx(null)
                    }}
                  >
                    <Trash2 size={14} />
                    {t.articleList.contextMenu.deletePermanently}
                  </div>
                  <div className="ctx-divider" />
                </>
              )}
              {article && !isTrash && !article.deletedAt && (
                <div
                  className="ctx-item"
                  onClick={() => {
                    markRead(article.id, !article.read)
                    setCtx(null)
                  }}
                >
                  {article.read ? <CircleDot size={14} /> : <Circle size={14} />}
                  {article.read
                    ? t.articleList.contextMenu.markAsUnread
                    : t.articleList.contextMenu.markAsRead}
                </div>
              )}
              {article &&
                !isTrash &&
                !article.deletedAt &&
                (isStarredView || Boolean(article.starred) || article.pinnedAt != null) && (
                  <div
                    className="ctx-item"
                    onClick={() => {
                      void pinArticle(article.id, article.pinnedAt == null)
                      setCtx(null)
                    }}
                  >
                    {article.pinnedAt != null ? <PinOff size={14} /> : <Pin size={14} />}
                    {article.pinnedAt != null
                      ? t.articleList.contextMenu.unpinFavorite
                      : t.articleList.contextMenu.pinFavorite}
                  </div>
                )}
              {article && (
                <>
                  <div
                    className="ctx-item"
                    onClick={() => {
                      navigator.clipboard.writeText(article.link)
                      setCtx(null)
                    }}
                  >
                    <Link2 size={14} />
                    {t.articleList.contextMenu.copyLink}
                  </div>
                  {article.thumbnail && settings.showArticleThumbnails && (
                    <div
                      className="ctx-item"
                      onClick={() => {
                        const articleId = article.id
                        const url = article.thumbnail && getThumbnailUrl(article.thumbnail)
                        setCtx(null)
                        void copyArticleImage({ img: featuredThumbImg(articleId), url })
                      }}
                    >
                      <Image size={14} />
                      {t.articleList.contextMenu.copyImage}
                    </div>
                  )}
                  <div
                    className="ctx-item"
                    onClick={() => {
                      window.api.openExternal(article.link)
                      setCtx(null)
                    }}
                  >
                    <ExternalLink size={14} />
                    {t.articleList.contextMenu.openInBrowser}
                  </div>
                  {!isTrash && !article.deletedAt && settings.openArticlesInTabs !== false && (
                    <>
                      <div
                        className="ctx-item"
                        onClick={() => {
                          useTabsStore.getState().openTab(
                            {
                              id: article.id,
                              title: article.title,
                              feedId: article.feedId,
                              feedTitle: article.feedTitle,
                              feedIcon: article.feedIcon,
                              url: article.link
                            },
                            true
                          )
                          setCtx(null)
                        }}
                      >
                        <BookOpen size={14} />
                        {t.articleList.contextMenu.openInNewTab}
                      </div>
                      <div
                        className="ctx-item"
                        onClick={() => {
                          useTabsStore.getState().openTab(
                            {
                              id: article.id,
                              title: article.title,
                              feedId: article.feedId,
                              feedTitle: article.feedTitle,
                              feedIcon: article.feedIcon,
                              url: article.link
                            },
                            false
                          )
                          if (!article.read) markRead(article.id, true)
                          setCtx(null)
                        }}
                      >
                        <Layers size={14} />
                        {t.articleList.contextMenu.openInBackgroundTab}
                      </div>
                    </>
                  )}
                </>
              )}
              {!isTrash && (
                <div
                  className="ctx-item"
                  onClick={() => {
                    const { currentQuery, markAllFilteredRead } = useArticlesStore.getState()
                    void markAllFilteredRead(currentQuery)
                    setCtx(null)
                  }}
                >
                  <CheckCheck size={14} />
                  {t.articleList.contextMenu.markAllAsRead}
                </div>
              )}
              {!isTrash && <div className="ctx-divider" />}
              {article && !isTrash && !article.deletedAt && (
                <div
                  className="ctx-item danger"
                  onClick={() => {
                    deleteArticleAndAdvance(article.id)
                    setCtx(null)
                  }}
                >
                  <Trash2 size={14} />
                  {t.articleList.contextMenu.deleteArticle}
                </div>
              )}
              <div
                className="ctx-item danger"
                onClick={async () => {
                  const { currentQuery } = useArticlesStore.getState()
                  const confirmed = await confirm({
                    title: isTrash
                      ? t.articleList.dialogs.emptyTrashTitle
                      : t.articleList.dialogs.deleteAllTitle,
                    message: isTrash
                      ? t.articleList.dialogs.emptyTrashMsg
                      : t.articleList.dialogs.deleteAllMsg,
                    confirmText: isTrash
                      ? t.articleList.dialogs.emptyTrashBtn
                      : t.articleList.dialogs.deleteAllBtn,
                    cancelText: t.sidebar.cancel,
                    variant: 'danger'
                  })
                  if (confirmed) {
                    if (isTrash) {
                      await emptyTrash()
                      selectArticle(null)
                    } else {
                      await deleteAllFilteredArticles(currentQuery)
                      selectArticle(null)
                    }
                  }
                  setCtx(null)
                }}
              >
                <Trash2 size={14} />
                {isTrash
                  ? t.articleList.contextMenu.emptyTrash
                  : plural(
                      pluralFamily(t.sidebar, 'moveFeedArticlesToTrash'),
                      totalCount,
                      language,
                      formatNum(totalCount)
                    )}
              </div>
            </div>
          )
        })()}

      <ConfirmDialog
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        confirmText={confirmState.confirmText}
        cancelText={confirmState.cancelText}
        variant={confirmState.variant}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </div>
  )
})

interface ArticleItemProps {
  article: Article
  folderName?: string
  isTrash?: boolean
  isStarredView?: boolean
  isLastPinned?: boolean
  selected: boolean
  contextActive?: boolean
  onSelect: (id: string | null) => void
  onContextMenu: (e: React.MouseEvent, id: string) => void
  style?: React.CSSProperties
  measureRef?: (el: HTMLElement | null) => void
  dataIndex?: number
}

const ArticleItem = memo(
  function ArticleItem({
    article,
    folderName,
    isTrash,
    isStarredView,
    isLastPinned,
    selected,
    contextActive,
    onSelect,
    onContextMenu,
    style,
    measureRef,
    dataIndex
  }: ArticleItemProps) {
    const { markRead, starArticle, pinArticle } = useArticlesStore()
    const { settings } = useSettingsStore()
    const { t, locale } = useTranslation()
    // Failed thumbnails swap the image for a fixed-height placeholder so the
    // card keeps its measured size across remounts.
    const [failedThumbnail, setFailedThumbnail] = useState<string>()

    const handleClick = useCallback(
      (e: React.MouseEvent) => {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault()
          e.stopPropagation()
          if (settings.openArticlesInTabs !== false) {
            useTabsStore.getState().openTab(
              {
                id: article.id,
                title: article.title,
                feedId: article.feedId,
                feedTitle: article.feedTitle,
                feedIcon: article.feedIcon,
                url: article.link
              },
              false
            )
            if (!isTrash && !article.deletedAt && !article.read) markRead(article.id, true)
            return
          }
        }

        if (selected) {
          onSelect(null)
          if (settings.openArticlesInTabs !== false) {
            useTabsStore.getState().closeTab(article.id)
          }
          return
        }

        if (settings.openArticlesInTabs !== false) {
          useTabsStore.getState().openTab(
            {
              id: article.id,
              title: article.title,
              feedId: article.feedId,
              feedTitle: article.feedTitle,
              feedIcon: article.feedIcon,
              url: article.link
            },
            true
          )
        } else {
          onSelect(article.id)
        }
      },
      [article, isTrash, markRead, onSelect, selected, settings.openArticlesInTabs]
    )

    const handleAuxClick = useCallback(
      (e: React.MouseEvent) => {
        if (e.button === 1 && settings.openArticlesInTabs !== false) {
          e.preventDefault()
          e.stopPropagation()
          useTabsStore.getState().openTab(
            {
              id: article.id,
              title: article.title,
              feedId: article.feedId,
              feedTitle: article.feedTitle,
              feedIcon: article.feedIcon,
              url: article.link
            },
            false
          )
          if (!isTrash && !article.deletedAt && !article.read) markRead(article.id, true)
        }
      },
      [article, isTrash, markRead, settings.openArticlesInTabs]
    )

    const isPinned = article.pinnedAt != null

    const handleStar = useCallback(
      (e: React.MouseEvent) => {
        e.stopPropagation()
        starArticle(article.id, !article.starred)
      },
      [article.id, article.starred, starArticle]
    )

    const handlePin = useCallback(
      (e: React.MouseEvent) => {
        e.stopPropagation()
        void pinArticle(article.id, !isPinned)
      },
      [article.id, isPinned, pinArticle]
    )

    const absoluteTime = new Date(article.pubDate).toLocaleString(locale, {
      dateStyle: 'medium',
      timeStyle: 'short'
    })
    const dateTooltipLabel = t.notifier.receivedAt.replace('{time}', absoluteTime)

    const isPriority = React.useMemo(() => {
      const priorityKeywords = settings.filters?.priorityKeywords ?? []
      if (priorityKeywords.length === 0) return false
      const title = normalizeSearchText(article.title)
      const snippet = normalizeSearchText(article.snippet)
      return priorityKeywords.some((kw) => {
        const k = normalizeSearchText(kw.trim())
        return k && (title.includes(k) || snippet.includes(k))
      })
    }, [settings.filters?.priorityKeywords, article.title, article.snippet])

    const hasVideo = React.useMemo(() => {
      if (typeof article.hasVideo === 'number') return article.hasVideo === 1
      return articleHasVideo(article)
    }, [article])

    return (
      <div
        ref={measureRef}
        data-index={dataIndex}
        className={`article-item ${isStarredView && isPinned ? 'pinned' : ''} ${isLastPinned ? 'pinned-group-end' : ''} ${selected ? 'active' : ''} ${contextActive ? 'context-active' : ''} ${article.read ? 'read' : ''} ${article.deletedAt ? 'deleted' : ''}`}
        data-article-id={article.id}
        role="option"
        aria-selected={selected}
        // Roving tab stop: the selected row, or the first one when nothing is
        // selected. The existing global shortcuts handle the arrow keys.
        tabIndex={selected || dataIndex === 0 ? 0 : -1}
        onClick={handleClick}
        onAuxClick={handleAuxClick}
        onContextMenu={(e) => onContextMenu(e, article.id)}
        style={style}
      >
        {/* Thumbnail strip */}
        {article.thumbnail && settings.showArticleThumbnails && (
          <div className="article-thumbnail" style={{ position: 'relative' }}>
            {article.thumbnail === failedThumbnail ? (
              // Fixed-height placeholder: the card keeps its measured size, so
              // a failed image never reflows the virtual list.
              <div className="article-thumbnail-failed">
                <ImageOff size={16} aria-hidden="true" />
              </div>
            ) : (
              <img
                src={getThumbnailUrl(article.thumbnail)}
                alt=""
                loading="lazy"
                onError={() => setFailedThumbnail(article.thumbnail)}
              />
            )}
            {hasVideo && (
              <div className="article-thumbnail-video-tag" title={t.articleList.videoBadgeTooltip}>
                <Play size={10} fill="currentColor" />
                <span>{t.articleList.videoBadge}</span>
              </div>
            )}
          </div>
        )}

        {/* Title row */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
          <div style={{ marginTop: 1, flexShrink: 0 }}>
            <FeedFavicon icon={article.feedIcon} title={article.feedTitle} size={16} />
          </div>
          <span className="article-title" style={{ flex: 1 }}>
            {article.title}
          </span>
          {hasVideo && (!article.thumbnail || !settings.showArticleThumbnails) && (
            <span className="article-video-badge" title={t.articleList.videoBadgeTooltip}>
              <Play size={9} fill="currentColor" />
              <span>{t.articleList.videoBadge}</span>
            </span>
          )}
          {isPriority && (
            <span className="article-priority-badge" title={t.articleList.relevantBadge}>
              <Star size={10} fill="var(--star)" color="var(--star)" />
              <span>{t.articleList.relevantBadge}</span>
            </span>
          )}
          {!isTrash && !article.deletedAt && (
            <div className="article-item-actions">
              {(isStarredView || isPinned) && (
                <Tooltip
                  label={isPinned ? t.articleViewer.unpin : t.articleViewer.pin}
                  placement="bottom"
                >
                  <button
                    onClick={handlePin}
                    className={`article-item-pin${isPinned ? ' is-pinned' : ''}`}
                    aria-label={isPinned ? t.articleViewer.unpin : t.articleViewer.pin}
                    aria-pressed={isPinned}
                  >
                    <Pin
                      size={13}
                      fill={isPinned ? 'var(--accent)' : 'none'}
                      color={isPinned ? 'var(--accent)' : 'var(--text-muted)'}
                    />
                  </button>
                </Tooltip>
              )}
              <Tooltip
                label={article.starred ? t.articleViewer.unstar : t.articleViewer.star}
                placement="bottom"
              >
                <button
                  onClick={handleStar}
                  className="article-item-star"
                  aria-label={article.starred ? t.articleViewer.unstar : t.articleViewer.star}
                  aria-pressed={Boolean(article.starred)}
                >
                  <Star
                    size={13}
                    fill={article.starred ? 'var(--star)' : 'none'}
                    color={article.starred ? 'var(--star)' : 'var(--text-muted)'}
                  />
                </button>
              </Tooltip>
            </div>
          )}
        </div>

        {/* Snippet */}
        <div className="article-snippet">{article.snippet}</div>

        {/* Meta: feed name + author (left) ... timestamp (right). Unread cards
            are marked by the accent stripe on the card's left edge instead of
            a dot here, so read cards never leave an empty slot. */}
        <div className="article-meta">
          {article.feedTitle && (
            <span
              style={{
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
            >
              {article.feedTitle}
            </span>
          )}
          {article.author &&
            article.author.trim().toLowerCase() !== article.feedTitle?.trim().toLowerCase() && (
              <>
                {article.feedTitle && <span style={{ flexShrink: 0 }}>·</span>}
                <span
                  style={{
                    minWidth: 0,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {article.author}
                </span>
              </>
            )}
          <span style={{ marginLeft: 'auto', flexShrink: 0 }} />
          {folderName && (
            <Tooltip label={t.articleList.feedFolder} placement="bottom">
              <span className="article-meta-folder">{folderName}</span>
            </Tooltip>
          )}
          <Tooltip label={dateTooltipLabel} placement="bottom">
            <span style={{ paddingLeft: folderName ? 0 : 8, flexShrink: 0, whiteSpace: 'nowrap' }}>
              {formatDate(article.pubDate, t)}
            </span>
          </Tooltip>
        </div>
      </div>
    )
  },
  (prev, next) =>
    prev.article.id === next.article.id &&
    prev.article.thumbnail === next.article.thumbnail &&
    prev.folderName === next.folderName &&
    prev.isTrash === next.isTrash &&
    prev.isStarredView === next.isStarredView &&
    prev.isLastPinned === next.isLastPinned &&
    prev.article.read === next.article.read &&
    prev.article.starred === next.article.starred &&
    prev.article.pinnedAt === next.article.pinnedAt &&
    prev.article.deletedAt === next.article.deletedAt &&
    prev.selected === next.selected &&
    prev.contextActive === next.contextActive &&
    prev.dataIndex === next.dataIndex &&
    prev.style?.transform === next.style?.transform
)

export { FeedFavicon }
export default ArticleList
