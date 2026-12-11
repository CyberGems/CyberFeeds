import React, { useEffect, useCallback, useRef, useState } from 'react'
import { useFeedsStore } from './store/feeds.store'
import { useArticlesStore } from './store/articles.store'
import { useUIStore } from './store/ui.store'
import { useSettingsStore } from './store/settings.store'
import { DEFAULT_SETTINGS, type ArticleQuery, type KeyboardShortcuts } from './types'
import { matchesAccelerator } from '@shared/shortcuts'
import { useColumnResize } from './hooks/useColumnResize'
import { useRowResize } from './hooks/useRowResize'
import { useOverlayDismiss } from './hooks/useOverlayDismiss'
import { useTranslation } from './hooks/useTranslation'
import { htmlLang } from '@shared/languages'
import TopBar from './components/TopBar'
import Sidebar from './components/Sidebar'
import ArticleList from './components/ArticleList'
import ArticleViewer from './components/ArticleViewer'
import ArticleTabBar from './components/ArticleTabBar'
import { useTabsStore } from './store/tabs.store'
import SettingsPanel from './components/SettingsPanel'
import AddFeedModal from './components/AddFeedModal'
import EditFeedModal from './components/EditFeedModal'
import AddFolderModal from './components/AddFolderModal'
import EditFolderModal from './components/EditFolderModal'
import InboxPanel from './components/InboxPanel'
import NotificationHistoryPanel from './components/NotificationHistoryPanel'
import AboutModal from './components/AboutModal'
import DoctorPanel from './components/DoctorPanel'
import CloseDialog from './components/CloseDialog'
import OnboardingWizard from './components/OnboardingWizard'
import Tooltip from './components/Tooltip'
import TextContextMenu from './components/TextContextMenu'
import ToastHost from './components/ToastHost'
import { UpdateNotificationModal } from './components/UpdateNotificationModal'
import { CleanupBanner } from './components/CleanupBanner'
import { interfaceScaleToZoomFactor } from '@shared/interface-scale'
import { applyTint } from './lib/apply-tint'
import { getReceivedAt } from '@shared/notification-time'
import type { PendingUpdate } from '@shared/update'

const SKIPPED_UPDATE_KEY = 'cyberfeeds_skipped_update_version'
const ARTICLE_LIST_MIN_WIDTH = 180
const ARTICLE_VIEWER_MIN_WIDTH = 250
const RESIZE_HANDLE_WIDTH = 4

export default function App(): JSX.Element {
  const { loadAll, refreshUnreadCounts } = useFeedsStore()
  const { load, refresh } = useArticlesStore()
  const {
    selectedFeedId,
    selectedArticleId,
    selectArticle,
    activePanel,
    layout,
    unreadOnly,
    readOnly,
    search,
    pendingFeedId,
    closePanel,
    quickFilter,
    cleanupNotice,
    dismissCleanupNotice
  } = useUIStore()
  const { load: loadSettings, settings } = useSettingsStore()
  const { t, language } = useTranslation()
  const dismissInbox = useOverlayDismiss(closePanel)
  const dismissHistory = useOverlayDismiss(closePanel)

  // First-run wizard: only after settings and feeds finish loading, and only
  // for profiles that never completed it and have no feeds yet. The preview
  // hook (Settings) forces it on regardless, without saving anything.
  const [bootReady, setBootReady] = useState(false)
  const [onboardingPreview, setOnboardingPreview] = useState(false)
  const feedCount = useFeedsStore((s) => s.feeds.length)
  // Latch: once the wizard is up it must not disappear mid-flow when the user
  // adds their first feed (feeds.length changes from 0); it closes only when
  // onboardingDone is saved (finish/skip) or the preview is dismissed. The
  // guarded render-phase setState is React's documented "adjust state during
  // render" pattern for storing information from previous renders.
  const [onboardingActive, setOnboardingActive] = useState(false)
  if (bootReady && !settings.onboardingDone && feedCount === 0 && !onboardingActive) {
    setOnboardingActive(true)
  }
  const showOnboarding =
    bootReady && (onboardingPreview || (onboardingActive && !settings.onboardingDone))

  // The document language must track the catalog: screen readers pick the
  // pronunciation from it, and a fixed `lang="en"` in index.html would announce
  // German or Spanish text with English phonetics. `htmlLang` in the registry
  // holds the BCP 47 tag for each shipped code.
  useEffect(() => {
    document.documentElement.lang = htmlLang(language)
  }, [language])

  // Preview trigger for the wizard. Dev-only: production gets the real
  // first-run flow with no preview entry point.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    window.__CYBERFEEDS_SHOW_ONBOARDING_PREVIEW__ = () => setOnboardingPreview(true)
    return () => {
      delete window.__CYBERFEEDS_SHOW_ONBOARDING_PREVIEW__
    }
  }, [])

  const [isSettingsClosing, setIsSettingsClosing] = useState(false)
  const handleCloseSettings = useCallback(() => {
    setIsSettingsClosing(true)
    setTimeout(() => {
      closePanel()
      setIsSettingsClosing(false)
    }, 200)
  }, [closePanel])
  const dismissSettings = useOverlayDismiss(handleCloseSettings)

  const [updateStatus, setUpdateStatus] = useState<PendingUpdate | null>(null)
  const [manualUpdateVersion, setManualUpdateVersion] = useState<string | null>(null)
  const [hiddenUpdateStage, setHiddenUpdateStage] = useState<string | null>(null)
  const [skippedUpdateVersion, setSkippedUpdateVersion] = useState(() => {
    try {
      return localStorage.getItem(SKIPPED_UPDATE_KEY)
    } catch {
      return null
    }
  })
  const noticeRef = useRef<HTMLDivElement | null>(null)
  const focusNextNotice = useRef(false)
  const noticeTrigger = useRef<HTMLElement | null>(null)
  const updateVersion = updateStatus?.release.version
  const updateNoticeStatus =
    updateVersion &&
    (updateVersion === manualUpdateVersion ||
      (bootReady && settings.autoUpdate && updateVersion !== skippedUpdateVersion))
      ? updateStatus
      : null
  const stage = updateStatus?.state === 'installing' ? 'downloaded' : updateStatus?.state
  const updateStage = updateNoticeStatus ? `${updateVersion}:${stage}` : null

  const attachNotice = useCallback((notice: HTMLDivElement | null) => {
    noticeRef.current = notice
    if (notice && focusNextNotice.current) {
      focusNextNotice.current = false
      notice.focus()
    }
  }, [])

  const handleShowUpdate = useCallback((version?: string) => {
    if (version) setManualUpdateVersion(version)
    setHiddenUpdateStage(null)
    const active = document.activeElement
    if (active instanceof HTMLElement && !noticeRef.current?.contains(active)) {
      noticeTrigger.current = active
    }
    if (noticeRef.current) noticeRef.current.focus()
    else focusNextNotice.current = true
  }, [])

  const dismissUpdate = (): void => {
    setHiddenUpdateStage(updateStage)
    noticeTrigger.current?.focus()
    noticeTrigger.current = null
  }
  const [showCloseDialog, setShowCloseDialog] = useState(false)

  // ── Resize hooks — MUST be at top level, before any conditionals ──────────
  const [sidebarDragging, setSidebarDragging] = useState(false)
  const [listDragging, setListDragging] = useState(false)
  const [listRowDragging, setListRowDragging] = useState(false)
  const {
    width: sidebarWidth,
    min: sidebarMin,
    max: sidebarMax,
    startDrag: startSidebarDrag,
    onKeyDown: onSidebarKeyDown
  } = useColumnResize('sidebar', 260, 260, 480)
  // Do not cap the article list at a fixed width. On wide or high-DPI displays
  // that leaves the reader wider than its real minimum size.
  const getArticleListMaxWidth = useCallback(() => {
    const mainArea = document.querySelector<HTMLElement>('.main-area')
    const availableWidth = mainArea?.clientWidth ?? window.innerWidth
    return Math.max(
      ARTICLE_LIST_MIN_WIDTH,
      availableWidth - ARTICLE_VIEWER_MIN_WIDTH - RESIZE_HANDLE_WIDTH
    )
  }, [])
  const {
    width: listWidth,
    min: listMin,
    max: listMax,
    startDrag: startListDrag,
    onKeyDown: onListKeyDown
  } = useColumnResize('articleList', 320, ARTICLE_LIST_MIN_WIDTH, getArticleListMaxWidth)
  const {
    height: listHeight,
    min: listRowMin,
    max: listRowMax,
    startDrag: startListRowDrag,
    onKeyDown: onListRowKeyDown
  } = useRowResize('articleList', 320, 160, 600)

  // Bootstrap
  useEffect(() => {
    Promise.all([loadSettings(), loadAll()]).then(() => {
      setBootReady(true)
    })
    void useTabsStore.getState().restoreSession()
    load({ limit: 60, offset: 0 })

    // Load unseen notifications count
    const lastChecked = Number(localStorage.getItem('lastCheckedNotificationsTime') || 0)
    // Seed main-process DB so the notifier badge computes the same unseen count.
    window.api.markNotificationsChecked(lastChecked)
    window.api.getNotificationHistory().then((history) => {
      const unseen = history.filter((h) => getReceivedAt(h) > lastChecked).length
      useUIStore.setState({ unseenNotificationsCount: unseen })
    })

    // Detect system username for welcoming greetings
    window.api
      .getUserInfo?.()
      .then((info) => {
        if (info?.username) {
          useUIStore.getState().setDetectedUserName(info.username)
        }
      })
      .catch(() => {})
  }, [load, loadAll, loadSettings])

  useEffect(() => {
    let active = true
    let receivedEvent = false
    const unsubscribe = window.api.onUpdateStatus((status) => {
      receivedEvent = true
      setUpdateStatus(status)
      setManualUpdateVersion((version) => (version === status?.release.version ? version : null))
      if (!status) setHiddenUpdateStage(null)
    })
    void window.api
      .getUpdateStatus()
      .then((snapshot) => {
        if (active && !receivedEvent) setUpdateStatus(snapshot)
      })
      .catch((error) => console.warn('[Updater] Could not read the update status:', error))
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  // Keep the new-feed loading state visible while the first poll is in flight.
  // A timeout also handles feeds that respond successfully without any articles.
  useEffect(() => {
    if (!pendingFeedId) return
    const timeout = window.setTimeout(() => {
      useUIStore.getState().setPendingFeedId(null)
    }, 15_000)
    return () => window.clearTimeout(timeout)
  }, [pendingFeedId])

  // Apply layout + font sizes from saved settings as CSS vars
  useEffect(() => {
    window.api.setZoomFactor(interfaceScaleToZoomFactor(settings.interfaceScale))
  }, [settings.interfaceScale])

  useEffect(() => {
    if (settings.layout) useUIStore.setState({ layout: settings.layout })
    if (settings.unreadOnly) useUIStore.setState({ unreadOnly: settings.unreadOnly })
    if (settings.sidebarFontSize) {
      document.documentElement.style.setProperty(
        '--sidebar-font-size',
        `${settings.sidebarFontSize}px`
      )
    }
    if (settings.listFontSize) {
      document.documentElement.style.setProperty('--list-font-size', `${settings.listFontSize}px`)
    }
    document.documentElement.setAttribute('data-theme', settings.theme || 'dark')
    applyTint(document.documentElement, settings.tint, settings.theme || 'dark')
    try {
      localStorage.setItem('cyberfeeds-theme', settings.theme || 'dark')
      // Mirrored for theme-boot.js, which paints before the settings load.
      localStorage.setItem('cyberfeeds-tint', settings.tint || 'cyan')
    } catch {
      /* ignore */
    }
  }, [
    settings.layout,
    settings.unreadOnly,
    settings.sidebarFontSize,
    settings.listFontSize,
    settings.theme,
    settings.tint
  ])

  const { filters } = settings

  // React to feed/filter changes
  useEffect(() => {
    const query: ArticleQuery = { limit: 60, offset: 0 }
    if (selectedFeedId === 'trash') {
      query.trashOnly = true
    } else if (selectedFeedId === 'starred') {
      query.starredOnly = true
    } else if (selectedFeedId) {
      query.feedId = selectedFeedId
    }

    if (selectedFeedId !== 'trash') {
      if (quickFilter === 'unread' || unreadOnly) {
        query.unreadOnly = true
      } else if (readOnly) {
        query.readOnly = true
      }

      if (quickFilter === 'today') {
        query.timeRange = 'today'
      } else if (quickFilter === 'video') {
        query.hasVideo = true
      } else if (quickFilter === 'priority') {
        const pKw = filters?.priorityKeywords ?? []
        if (pKw.length > 0) {
          query.priorityKeywords = pKw
        } else {
          query.starredOnly = true
        }
      }

      if (filters?.muteAction === 'hide' && filters.muteKeywords?.length > 0) {
        query.muteKeywords = filters.muteKeywords
      }
    }

    if (search) query.search = search
    load(query)
  }, [selectedFeedId, unreadOnly, readOnly, search, quickFilter, filters, load])

  // Listen for new articles from main process
  useEffect(() => {
    let checkTimer: ReturnType<typeof setTimeout> | null = null
    // Trailing debounce: a fetch cycle pushes once per feed as it completes,
    // so a leading check would fire between pushes and fragment the pending
    // count into several consecutive pills. Resetting the timer on every
    // push consolidates the whole wave into one check with the full count.
    const scheduleArticleCheck = (): void => {
      if (checkTimer) clearTimeout(checkTimer)
      checkTimer = setTimeout(async () => {
        checkTimer = null
        void refreshUnreadCounts()

        const { articles, totalCount, currentQuery } = useArticlesStore.getState()
        if (Object.keys(currentQuery).length === 0) return

        // If list is empty (e.g. initial view), load directly
        if (articles.length === 0) {
          void refresh()
          return
        }

        // List is active: check if new articles arrived for the current query
        try {
          const newTotal = await window.api.getArticleCount(currentQuery)
          if (useArticlesStore.getState().currentQuery !== currentQuery) return
          if (newTotal > totalCount) {
            useArticlesStore.getState().setIncomingCount(newTotal - totalCount)
          }
        } catch (err) {
          console.error('[App] Failed to check for incoming articles:', err)
        }
      }, 1200)
    }

    const unsub = window.api.onArticlesUpdated(async (data) => {
      const isPending = data.feedId === useUIStore.getState().pendingFeedId
      const isEmpty = useArticlesStore.getState().articles.length === 0
      if (isPending || isEmpty) {
        await refresh()
        await refreshUnreadCounts()
        if (isPending) {
          useUIStore.getState().setPendingFeedId(null)
        }
      } else {
        scheduleArticleCheck()
      }
    })
    return () => {
      unsub()
      if (checkTimer) clearTimeout(checkTimer)
    }
  }, [refresh, refreshUnreadCounts])

  // Listen for open article requests (e.g. from notifier click or tray menu)
  useEffect(() => {
    const unsub = window.api.onOpenArticle(async (feedId, articleId) => {
      useUIStore.setState({
        selectedFeedId: !feedId || feedId === 'all' ? null : feedId,
        activePanel: null
      })
      if (!articleId) return
      const found = useArticlesStore.getState().articles.find((a) => a.id === articleId)
      if (found) {
        useTabsStore.getState().openTab(found, true)
      } else {
        try {
          const art = await window.api.getArticleById(articleId)
          if (art) {
            useTabsStore.getState().openTab(art, true)
          }
        } catch {
          /* ignore lookup errors */
        }
      }
    })
    return unsub
  }, [])

  // Listen for open settings requests (e.g. from tray menu or notifier)
  useEffect(() => {
    const unsub = window.api.onOpenSettings((tab) => {
      useUIStore.setState({
        activePanel: 'settings',
        settingsInitialTab: tab || null
      })
    })
    return unsub
  }, [])

  // Listen for open about requests (e.g. from tray branding, like CyberViewer)
  useEffect(() => {
    const unsub = window.api.onOpenAbout((opts) => {
      useUIStore.setState({ activePanel: 'about', aboutAutoCheck: !!opts?.checkUpdates })
    })
    return unsub
  }, [])

  // Listen for real-time notifications to update unseen badge count
  useEffect(() => {
    const unsubBatch = window.api.onNewNotificationBatch
      ? window.api.onNewNotificationBatch((payload) => {
          useUIStore.setState((s) => ({
            unseenNotificationsCount: s.unseenNotificationsCount + payload.totalCount
          }))
        })
      : undefined

    const unsubNew = window.api.onNewNotification(() => {
      if (!unsubBatch) {
        useUIStore.setState((s) => ({ unseenNotificationsCount: s.unseenNotificationsCount + 1 }))
      }
    })

    return () => {
      unsubBatch?.()
      unsubNew()
    }
  }, [])

  // Listen for opening notification history from the notifier sub-app
  useEffect(() => {
    const unsub = window.api.onOpenHistory(() => {
      useUIStore.setState({ activePanel: 'history' })
    })
    return unsub
  }, [])

  // Listen for polling toggled requests from tray context menu
  useEffect(() => {
    const unsub = window.api.onPollingToggled((pollingEnabled) => {
      useSettingsStore.setState((s) => ({ settings: { ...s.settings, pollingEnabled } }))
    })
    return unsub
  }, [])

  // Settings mutated from the main process (e.g. mute-feed from a notification card)
  useEffect(() => {
    const unsub = window.api.onSettingsChanged((raw) => {
      const incoming = raw as typeof DEFAULT_SETTINGS
      const current = useSettingsStore.getState().settings
      useSettingsStore.setState({
        settings: {
          ...DEFAULT_SETTINGS,
          ...current,
          ...incoming,
          notifications: {
            ...DEFAULT_SETTINGS.notifications,
            ...current.notifications,
            ...incoming.notifications
          }
        }
      })
    })
    return unsub
  }, [])

  // Window close confirmation dialog listener
  useEffect(() => {
    const unsub = window.api.onConfirmClose?.(() => {
      setShowCloseDialog(true)
    })
    return () => unsub?.()
  }, [])

  // Auto-cleanup listener from main process
  useEffect(() => {
    const unsub = window.api.onCleanupCompleted?.((data) => {
      useFeedsStore.getState().loadAll()
      useArticlesStore.getState().refresh()
      const showBanner = useSettingsStore.getState().settings.cleanupShowBanner !== false
      if (showBanner && (data.deletedArticles > 0 || data.purgedTrash > 0)) {
        useUIStore.getState().setCleanupNotice(data)
      }
    })
    return () => unsub?.()
  }, [])

  // Keyboard shortcuts
  const handleKey = useCallback(
    (e: KeyboardEvent) => {
      const isEditableTarget = (target: EventTarget | null): boolean => {
        return (
          target instanceof HTMLElement &&
          Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
        )
      }

      if (!isEditableTarget(e.target)) {
        const shortcuts = useSettingsStore.getState().settings?.shortcuts as
          KeyboardShortcuts | undefined
        if (shortcuts) {
          if (
            shortcuts.showHide?.enabled &&
            !shortcuts.showHide?.global &&
            matchesAccelerator(e, shortcuts.showHide.accelerator)
          ) {
            e.preventDefault()
            e.stopPropagation()
            window.api.windowHide()
            return
          }

          if (
            shortcuts.notifications?.enabled &&
            !shortcuts.notifications?.global &&
            matchesAccelerator(e, shortcuts.notifications.accelerator)
          ) {
            e.preventDefault()
            e.stopPropagation()
            useUIStore.setState((s) => ({
              activePanel: s.activePanel === 'history' ? null : 'history'
            }))
            return
          }

          if (
            shortcuts.settings?.enabled &&
            !shortcuts.settings?.global &&
            matchesAccelerator(e, shortcuts.settings.accelerator)
          ) {
            e.preventDefault()
            e.stopPropagation()
            if (activePanel === 'settings') {
              handleCloseSettings()
            } else {
              useUIStore.setState({ activePanel: 'settings' })
            }
            return
          }

          if (
            shortcuts.fetch?.enabled &&
            !shortcuts.fetch?.global &&
            matchesAccelerator(e, shortcuts.fetch.accelerator)
          ) {
            e.preventDefault()
            e.stopPropagation()
            void window.api.fetchAllFeeds()
            return
          }
        }
      }

      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'f') {
        if (activePanel && activePanel !== 'history') return
        e.preventDefault()
        e.stopPropagation()
        const searchInput = document.querySelector<HTMLInputElement>(
          activePanel === 'history'
            ? '[data-notification-search]'
            : 'input[data-article-search="true"]'
        )
        if (searchInput) {
          searchInput.focus()
          searchInput.select()
          if (!activePanel) window.dispatchEvent(new Event('cyberfeeds:open-search-history'))
        }
        return
      }

      // Ctrl+W: Close active tab
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'w') {
        if (activePanel) return
        const { activeTabId, closeTab } = useTabsStore.getState()
        if (activeTabId) {
          e.preventDefault()
          e.stopPropagation()
          closeTab(activeTabId)
          return
        }
      }

      // Ctrl+Tab / Ctrl+Shift+Tab: Cycle through open tabs
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === 'Tab') {
        if (activePanel) return
        const { tabs, activeTabId, setActiveTab } = useTabsStore.getState()
        if (tabs.length > 1 && activeTabId) {
          e.preventDefault()
          e.stopPropagation()
          const curIdx = tabs.findIndex((t) => t.id === activeTabId)
          if (curIdx >= 0) {
            const nextIdx = e.shiftKey
              ? (curIdx - 1 + tabs.length) % tabs.length
              : (curIdx + 1) % tabs.length
            setActiveTab(tabs[nextIdx].id)
          }
          return
        }
      }

      if (e.key === 'Escape') {
        if (
          useUIStore.getState().topbarMenuOpen ||
          document.querySelector('[data-text-context-menu]')
        )
          return
        // Layers that own Escape themselves: confirm/alert/close dialogs and
        // the selection flyout. Defer to their handlers instead of closing
        // the panel or the active tab underneath them.
        if (document.querySelector('[data-dialog-open], .selection-flyout')) return
        if (
          e.target instanceof Element &&
          e.target.closest(
            '.form-select:open, [data-article-search-area], .update-notification-modal'
          )
        )
          return
        if (
          e.target instanceof HTMLInputElement &&
          e.target.hasAttribute('data-notification-search') &&
          e.target.value
        )
          return
        if (activePanel) {
          if (activePanel === 'settings') {
            // Offer the Escape to the settings search first: while it has a
            // query it consumes the key to clear itself before closing.
            const consumed = !window.dispatchEvent(new CustomEvent('cf-settings-search-escape'))
            if (consumed) return
            handleCloseSettings()
          } else {
            closePanel()
          }
          return
        }
        const { activeTabId, closeTab } = useTabsStore.getState()
        if (activeTabId) {
          closeTab(activeTabId)
        } else if (selectedArticleId) {
          selectArticle(null)
        }
      }
    },
    [activePanel, handleCloseSettings, closePanel, selectedArticleId, selectArticle]
  )

  useEffect(() => {
    window.addEventListener('keydown', handleKey, true)
    return () => window.removeEventListener('keydown', handleKey, true)
  }, [handleKey])

  // Below this width the three-panel minimums (sidebar 260 + list 180 +
  // reader 250) squeeze the reader, so the sidebar collapses away and the
  // layout behaves as two-panel until the window grows again.
  const [narrowWindow, setNarrowWindow] = useState(
    () => window.matchMedia('(max-width: 859px)').matches
  )
  useEffect(() => {
    const query = window.matchMedia('(max-width: 859px)')
    const onChange = (e: MediaQueryListEvent): void => setNarrowWindow(e.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  // ArticleList owns ↑/↓/J/K/Enter/M in list layouts, but it unmounts in
  // one-panel, where the shortcuts advertised by the welcome lounge and the
  // onboarding wizard must still work. This mirrors that contract against
  // the stores directly (no list to scroll here), minus Delete, whose
  // confirm-and-advance flow stays with the list.
  useEffect(() => {
    if (layout !== 'one-panel') return
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return
      const ui = useUIStore.getState()
      if (ui.activePanel || ui.topbarMenuOpen) return
      if (
        document.querySelector(
          '[data-dialog-open], [data-text-context-menu], .selection-flyout, .article-tabs-dropdown'
        )
      )
        return

      const list = useArticlesStore.getState().articles
      const selectByIndex = (index: number): void => {
        const next = list[index]
        if (next) useUIStore.getState().selectArticle(next.id)
      }

      const target = e.target
      const editable =
        target instanceof HTMLElement &&
        Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
      if (editable) {
        if (e.key === 'ArrowDown') {
          ;(target as HTMLElement).blur()
          selectByIndex(0)
        }
        return
      }
      if (list.length === 0) return

      const keyLower = e.key.toLowerCase()
      if (keyLower === 'm') {
        if (e.repeat) return
        const targetId = ui.selectedArticleId || list[0]?.id
        const article = targetId ? list.find((a) => a.id === targetId) : undefined
        if (!targetId || !article) return
        e.preventDefault()
        e.stopPropagation()
        void useArticlesStore.getState().markRead(targetId, !article.read)
        return
      }

      if (e.key === 'Enter') {
        if (e.repeat) return
        // A focused button or tab activates natively; do not swallow it.
        if (
          target instanceof Element &&
          target.closest('button, a[href], [role="button"], [role="tab"]')
        )
          return
        if (!ui.selectedArticleId) {
          selectByIndex(0)
          return
        }
        e.preventDefault()
        e.stopPropagation()
        const article = list.find((a) => a.id === ui.selectedArticleId)
        if (article && !article.read && ui.selectedFeedId !== 'trash') {
          void useArticlesStore.getState().markRead(article.id, true)
        }
        document
          .querySelector<HTMLElement>('.viewer-content, .reader-pane, .article-viewer')
          ?.focus?.()
        return
      }

      const isNext = e.key === 'ArrowDown' || keyLower === 'j'
      const isPrev = e.key === 'ArrowUp' || keyLower === 'k'
      if (!isNext && !isPrev && e.key !== 'Home' && e.key !== 'End') return
      // The tab strip owns its arrow/Home/End focus movement.
      if (target instanceof Element && target.closest('[role="tablist"]')) return

      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Home') {
        selectByIndex(0)
        return
      }
      if (e.key === 'End') {
        selectByIndex(list.length - 1)
        return
      }
      const idx = ui.selectedArticleId ? list.findIndex((a) => a.id === ui.selectedArticleId) : -1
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
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [layout])

  // Drag handlers (track active state for .active class on handle)
  const handleSidebarDrag = useCallback(
    (e: React.MouseEvent) => {
      setSidebarDragging(true)
      startSidebarDrag(e)
      const onUp = (): void => {
        setSidebarDragging(false)
        window.removeEventListener('mouseup', onUp)
      }
      window.addEventListener('mouseup', onUp)
    },
    [startSidebarDrag]
  )

  const handleListDrag = useCallback(
    (e: React.MouseEvent) => {
      setListDragging(true)
      startListDrag(e)
      const onUp = (): void => {
        setListDragging(false)
        window.removeEventListener('mouseup', onUp)
      }
      window.addEventListener('mouseup', onUp)
    },
    [startListDrag]
  )

  const handleListRowDrag = useCallback(
    (e: React.MouseEvent) => {
      setListRowDragging(true)
      startListRowDrag(e)
      const onUp = (): void => {
        setListRowDragging(false)
        window.removeEventListener('mouseup', onUp)
      }
      window.addEventListener('mouseup', onUp)
    },
    [startListRowDrag]
  )

  const showArticleList = layout !== 'one-panel'
  const showSidebar = (layout === 'three-panel' || layout === 'horizontal-split') && !narrowWindow
  const isHorizontalSplit = layout === 'horizontal-split'

  return (
    <div id="root">
      {showOnboarding && (
        <OnboardingWizard preview={onboardingPreview} onClose={() => setOnboardingPreview(false)} />
      )}
      <TopBar
        updateVersion={updateNoticeStatus?.release.version}
        onShowUpdate={() => handleShowUpdate()}
      />
      {cleanupNotice && <CleanupBanner notice={cleanupNotice} onDismiss={dismissCleanupNotice} />}
      <div className="app-layout">
        {showSidebar && <Sidebar />}
        {showSidebar && (
          <Tooltip label={t.common.resizeSidebar} placement="right">
            <div
              className={`resize-handle${sidebarDragging ? ' active' : ''}`}
              role="separator"
              tabIndex={0}
              aria-orientation="vertical"
              aria-label={t.common.resizeSidebar}
              aria-valuemin={sidebarMin}
              aria-valuemax={sidebarMax}
              aria-valuenow={sidebarWidth}
              onMouseDown={handleSidebarDrag}
              onKeyDown={onSidebarKeyDown}
            />
          </Tooltip>
        )}
        <div className={`main-area${isHorizontalSplit ? ' horizontal-split' : ''}`}>
          {showArticleList && <ArticleList />}
          {showArticleList && (
            <Tooltip
              label={
                isHorizontalSplit ? t.common.resizeArticleListVertical : t.common.resizeArticleList
              }
              placement={isHorizontalSplit ? 'bottom' : 'right'}
            >
              <div
                className={`resize-handle${isHorizontalSplit ? ' resize-handle-horizontal' : ''}${(isHorizontalSplit ? listRowDragging : listDragging) ? ' active' : ''}`}
                role="separator"
                tabIndex={0}
                aria-orientation={isHorizontalSplit ? 'horizontal' : 'vertical'}
                aria-label={
                  isHorizontalSplit
                    ? t.common.resizeArticleListVertical
                    : t.common.resizeArticleList
                }
                aria-valuemin={isHorizontalSplit ? listRowMin : listMin}
                aria-valuemax={isHorizontalSplit ? listRowMax : listMax}
                aria-valuenow={isHorizontalSplit ? listHeight : listWidth}
                onMouseDown={isHorizontalSplit ? handleListRowDrag : handleListDrag}
                onKeyDown={isHorizontalSplit ? onListRowKeyDown : onListKeyDown}
              />
            </Tooltip>
          )}
          <div className="article-reader-column">
            <ArticleTabBar />
            <ArticleViewer key={selectedArticleId} />
          </div>
        </div>
      </div>

      {/* Panels */}
      {(activePanel === 'settings' || isSettingsClosing) && (
        <div className={`panel-overlay ${isSettingsClosing ? 'closing' : ''}`} {...dismissSettings}>
          <SettingsPanel onClose={handleCloseSettings} />
        </div>
      )}
      {activePanel === 'inbox' && (
        <div className="panel-overlay" {...dismissInbox}>
          <InboxPanel />
        </div>
      )}
      {activePanel === 'history' && (
        <div className="panel-overlay" {...dismissHistory}>
          <NotificationHistoryPanel />
        </div>
      )}
      {activePanel === 'addFeed' && <AddFeedModal />}
      {activePanel === 'editFeed' && <EditFeedModal />}
      {activePanel === 'addFolder' && <AddFolderModal />}
      {activePanel === 'editFolder' && <EditFolderModal />}
      {activePanel === 'about' && <AboutModal onUpdateAvailable={handleShowUpdate} />}
      {activePanel === 'doctor' && <DoctorPanel />}

      {/* Rich Notification Modal for Updates */}
      {updateNoticeStatus && updateStage !== hiddenUpdateStage && (
        <UpdateNotificationModal
          status={updateNoticeStatus}
          noticeRef={attachNotice}
          onClose={dismissUpdate}
          onSkip={(version) => {
            try {
              localStorage.setItem(SKIPPED_UPDATE_KEY, version)
            } catch (error) {
              console.warn('[Updater] Could not save the skipped version:', error)
            }
            setSkippedUpdateVersion(version)
            setManualUpdateVersion(null)
            dismissUpdate()
          }}
          onDownload={(version) => {
            if (skippedUpdateVersion === version) {
              try {
                localStorage.removeItem(SKIPPED_UPDATE_KEY)
              } catch (error) {
                console.warn('[Updater] Could not clear the skipped version:', error)
              }
              setSkippedUpdateVersion(null)
            }
            setManualUpdateVersion(version)
            return window.api.downloadUpdate(version)
          }}
        />
      )}
      {/* Close Window Confirmation Dialog */}
      <CloseDialog isOpen={showCloseDialog} onClose={() => setShowCloseDialog(false)} />
      <TextContextMenu />
      <ToastHost />
    </div>
  )
}
