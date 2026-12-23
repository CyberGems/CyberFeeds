import { useState, useEffect, useMemo, useRef, useCallback, type KeyboardEvent } from 'react'
import {
  Settings,
  Bell,
  Sliders,
  Palette,
  Database,
  Keyboard,
  X,
  Search,
  Filter
} from 'lucide-react'
import { useUIStore } from '../store/ui.store'
import { useSettingsStore } from '../store/settings.store'
import { useConfirm } from '../hooks/useConfirm'
import { moveListFocus } from '../lib/keyboard-nav'
import { useAlert } from '../hooks/useAlert'
import { useModalFocus } from '../hooks/useModalFocus'
import ConfirmDialog from './ConfirmDialog'
import AlertDialog from './AlertDialog'
import Tooltip from './Tooltip'
import { SettingsTabIntro } from './settings/shared'
import { TAB_META, type DisplayInfo } from './settings/meta'
import { GeneralSettingsTab } from './settings/GeneralSettingsTab'
import { AppearanceSettingsTab } from './settings/AppearanceSettingsTab'
import { FiltersSettingsTab } from './settings/FiltersSettingsTab'
import { NotificationsSettingsTab } from './settings/NotificationsSettingsTab'
import { KeyboardSettingsTab } from './settings/KeyboardSettingsTab'
import { BackupMaintenanceSettingsTab } from './settings/BackupMaintenanceSettingsTab'
import type { SettingsTabContext } from './settings/types'
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type KeyboardShortcuts,
  type AutoBackupFileInfo
} from '../types'
import { createPendingSave } from '../lib/pending-save'
import { useTranslation } from '../hooks/useTranslation'
import { intlLocale } from '@shared/languages'
import { useFeedsStore } from '../store/feeds.store'
import { normalizeSearchText } from '@shared/search-text'
import { plural, pluralFamily } from '@shared/plural'
import { BrandIcon, BrandWordmark } from './BrandMark'

interface AppVersionInfo {
  app: string
}

type ActiveTab =
  'general' | 'appearance' | 'filters' | 'notifications' | 'keyboard' | 'backupMaintenance'
type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

function applySearchHighlight(ranges: Range[], index: number): void {
  const registry = CSS.highlights
  if (!registry) return
  const current = ranges[index]
  if (current) {
    registry.set('cf-settings-current', new Highlight(current))
    current.startContainer.parentElement?.scrollIntoView({ block: 'center' })
  } else {
    registry.delete('cf-settings-current')
  }
}

interface SettingsPanelProps {
  onClose?: () => void
}

export default function SettingsPanel({ onClose }: SettingsPanelProps): JSX.Element {
  const { closePanel: storeClosePanel, openPanel } = useUIStore()
  const closePanel = onClose || storeClosePanel
  const { settings, save } = useSettingsStore()
  const { feeds, folders, loadAll, deleteAllFeeds } = useFeedsStore()
  const { confirm, confirmState, handleConfirm, handleCancel } = useConfirm()
  const { alert, alertState, handleClose } = useAlert()
  const [local, setLocal] = useState<AppSettings>({ ...settings })
  const [importing, setImporting] = useState(false)
  const [opmlImporting, setOpmlImporting] = useState(false)
  const [displays, setDisplays] = useState<DisplayInfo[]>([])
  const [testing, setTesting] = useState(false)
  const initialTab = useUIStore((s) => s.settingsInitialTab) as ActiveTab | null
  const settingsFocusField = useUIStore((s) => s.settingsFocusField)
  const [activeTab, setActiveTab] = useState<ActiveTab>(initialTab || 'general')
  const [appliedInitialTab, setAppliedInitialTab] = useState<ActiveTab | null>(initialTab)
  if (initialTab && initialTab !== appliedInitialTab) {
    // The panel stays mounted between opens, so a later request to open a
    // specific tab is applied here rather than in an effect: the tab is right
    // in the same commit, and the store is cleared once.
    setAppliedInitialTab(initialTab)
    setActiveTab(initialTab)
    useUIStore.setState({ settingsInitialTab: null })
  }
  const panelRef = useModalFocus<HTMLDivElement>()
  const userNameInputRef = useRef<HTMLInputElement>(null)
  const maintenanceCardRef = useRef<HTMLDivElement>(null)
  const closeAfterNameConfirmRef = useRef(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  // Bumped on every completed settings write so the separator pulse replays
  // its animation on each save action (suite standard).
  const [savePulse, setSavePulse] = useState(0)
  const [newPriorityInput, setNewPriorityInput] = useState('')
  const [newMuteInput, setNewMuteInput] = useState('')
  const [priorityKeywordError, setPriorityKeywordError] = useState(false)
  const [muteKeywordError, setMuteKeywordError] = useState(false)
  // Per-field invalid-number flags, surfaced inline instead of silently
  // discarding what the user typed.
  const [numericErrors, setNumericErrors] = useState<Record<string, boolean>>({})
  const setNumericError = (key: string, invalid: boolean): void => {
    setNumericErrors((prev) => (prev[key] === invalid ? prev : { ...prev, [key]: invalid }))
  }
  const [autoBackupsList, setAutoBackupsList] = useState<AutoBackupFileInfo[]>([])
  const [loadingAutoBackups, setLoadingAutoBackups] = useState(false)
  const [isCleaning, setIsCleaning] = useState(false)
  const [cleanupStatus, setCleanupStatus] = useState<{
    deletedArticles: number
    purgedTrash: number
  } | null>(null)
  const [cleanupError, setCleanupError] = useState<string | null>(null)
  const [runningAutoBackup, setRunningAutoBackup] = useState(false)
  const [actionFile, setActionFile] = useState<string | null>(null)
  const [appVersion, setAppVersion] = useState('')
  const [detectedBrowsers, setDetectedBrowsers] = useState<
    import('../../../shared/types').DetectedBrowser[]
  >([])
  const { t, language } = useTranslation()

  // ─── Settings search ──────────────────────────────────────────────────────
  // DOM text search over the visible tab (CSS Custom Highlight API, so React
  // never owns the highlight nodes) plus a cross-tab index over the translated
  // texts so a query can hop to the tab that contains it.
  const searchInputRef = useRef<HTMLInputElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const tabChipsRef = useRef<HTMLDivElement>(null)
  const searchRangesRef = useRef<Range[]>([])
  const searchCurrentMatchRef = useRef(0)
  const searchRerunTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchMatchCount, setSearchMatchCount] = useState(0)
  const [searchCurrentMatch, setSearchCurrentMatch] = useState(0)

  const setSearchMatchPosition = useCallback((position: number): void => {
    searchCurrentMatchRef.current = position
    setSearchCurrentMatch(position)
  }, [])

  const searchTabStrings = useMemo((): Array<{ id: ActiveTab; strings: string[] }> => {
    type SettingsTranslations = ReturnType<typeof useTranslation>['t']['settings']
    const collect = (value: unknown, out: string[]): void => {
      if (typeof value === 'string') {
        if (value.trim()) out.push(value)
        return
      }
      if (Array.isArray(value)) {
        for (const item of value) collect(item, out)
        return
      }
      if (value && typeof value === 'object') {
        for (const item of Object.values(value)) collect(item, out)
      }
    }
    const grab = (pick: (st: SettingsTranslations) => unknown): string[] => {
      const out: string[] = []
      collect(pick(t.settings), out)
      return out
    }
    return [
      {
        id: 'general',
        strings: grab((st) => [st.general, t.about.autoUpdates, t.about.autoUpdatesHint])
      },
      {
        id: 'appearance',
        strings: grab((st) => [
          st.general.layout,
          st.general.theme,
          st.general.themes,
          st.general.suitePromoTitle,
          st.fontSizes
        ])
      },
      { id: 'filters', strings: grab((st) => st.filters) },
      { id: 'notifications', strings: grab((st) => st.notifications) },
      { id: 'keyboard', strings: grab((st) => st.keyboard) },
      {
        id: 'backupMaintenance',
        strings: grab((st) => [
          st.autoBackup,
          st.backupData,
          st.maintenance,
          st.backup,
          t.doctor.explanation,
          t.sidebar.feedsDoctor
        ])
      }
    ]
  }, [t])

  const searchOtherTabsList = useMemo((): Array<{
    id: ActiveTab
    label: string
    count: number
  }> => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    return searchTabStrings
      .filter((entry) => entry.id !== activeTab)
      .map((entry) => ({
        id: entry.id,
        label: t.settings.tabs[entry.id],
        count: entry.strings.filter((txt) => txt.toLowerCase().includes(q)).length
      }))
      .filter((entry) => entry.count > 0)
  }, [searchQuery, activeTab, searchTabStrings, t])

  // While searching, tabs without any match disappear from the nav. The
  // active tab always stays visible so the user knows where they are.
  const searchMatchedTabs = useMemo((): Set<ActiveTab> | null => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return null
    const matched = new Set<ActiveTab>()
    for (const entry of searchTabStrings) {
      if (entry.strings.some((txt) => txt.toLowerCase().includes(q))) matched.add(entry.id)
    }
    if (searchMatchCount > 0) matched.add(activeTab)
    return matched
  }, [searchQuery, searchTabStrings, searchMatchCount, activeTab])

  const runSettingsSearch = useCallback(
    (keepPosition: boolean): void => {
      const container = contentRef.current
      const registry = CSS.highlights
      if (!registry) return
      const q = searchQuery.trim()
      if (!container || !q) {
        searchRangesRef.current = []
        registry.delete('cf-settings-matches')
        registry.delete('cf-settings-current')
        if (container) {
          for (const child of Array.from(container.children) as HTMLElement[]) {
            child.removeAttribute('data-search-hidden')
          }
        }
        setSearchMatchCount(0)
        setSearchMatchPosition(0)
        return
      }
      const ranges: Range[] = []
      // The no-results message lives inside the container; never let the
      // search match its own text and hide everything else.
      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
        acceptNode: (node: Node): number =>
          node.parentElement?.closest('[data-settings-empty]')
            ? NodeFilter.FILTER_REJECT
            : NodeFilter.FILTER_ACCEPT
      })
      const lower = q.toLowerCase()
      let node = walker.nextNode()
      while (node) {
        const text = node.nodeValue ?? ''
        if (text.trim()) {
          let idx = text.toLowerCase().indexOf(lower)
          while (idx !== -1) {
            const range = new Range()
            range.setStart(node, idx)
            range.setEnd(node, idx + q.length)
            ranges.push(range)
            idx = text.toLowerCase().indexOf(lower, idx + q.length)
          }
        }
        node = walker.nextNode()
      }
      // Filter mode: hide every direct child (settings card) without a match so
      // only the relevant cards remain visible while searching.
      const visibleChildren = new Set<Element>()
      for (const range of ranges) {
        let el = range.startContainer.parentElement as HTMLElement | null
        while (el && el !== container) {
          if (el.parentElement === container) visibleChildren.add(el)
          el = el.parentElement
        }
      }
      for (const child of Array.from(container.children) as HTMLElement[]) {
        child.toggleAttribute(
          'data-search-hidden',
          !visibleChildren.has(child) && !child.hasAttribute('data-settings-empty')
        )
      }
      searchRangesRef.current = ranges
      registry.set('cf-settings-matches', new Highlight(...ranges))
      const previous = searchCurrentMatchRef.current
      const currentIdx =
        keepPosition && previous > 0 ? Math.min(previous - 1, ranges.length - 1) : 0
      setSearchMatchCount(ranges.length)
      setSearchMatchPosition(ranges.length ? currentIdx + 1 : 0)
      // Apply the current highlight here: the position (and therefore the
      // effect that used to own this) often stays at 1 across queries, which
      // left stale ranges from the previous query painted on screen.
      applySearchHighlight(ranges, currentIdx)
    },
    [searchQuery, setSearchMatchPosition]
  )

  // Refresh highlight + scroll on explicit navigation (Enter/Shift+Enter)
  useEffect(() => {
    applySearchHighlight(searchRangesRef.current, searchCurrentMatch - 1)
  }, [searchCurrentMatch])

  // Re-run on query or tab change (position resets to the first match)
  useEffect(() => {
    runSettingsSearch(false)
  }, [runSettingsSearch, activeTab])

  // The panel re-renders as toggles change; keep the highlights accurate
  useEffect(() => {
    const container = contentRef.current
    if (!container) return
    const observer = new MutationObserver(() => {
      if (!searchQuery.trim()) return
      if (searchRerunTimer.current) clearTimeout(searchRerunTimer.current)
      searchRerunTimer.current = setTimeout(() => runSettingsSearch(true), 180)
    })
    observer.observe(container, { childList: true, subtree: true, characterData: true })
    return () => {
      observer.disconnect()
      if (searchRerunTimer.current) clearTimeout(searchRerunTimer.current)
    }
  }, [searchQuery, runSettingsSearch])

  // Global highlights are document-scoped: clear them when the modal closes
  useEffect(
    () => () => {
      try {
        CSS.highlights?.delete('cf-settings-matches')
        CSS.highlights?.delete('cf-settings-current')
      } catch {
        /* ignore */
      }
    },
    []
  )

  // Focus the search bar as soon as the modal opens
  useEffect(() => {
    searchInputRef.current?.focus()
  }, [])

  // The window-level Escape handler in App.tsx offers the Escape to the search
  // first: consume it while there is a query so Esc clears before it closes.
  useEffect(() => {
    const onEscape = (e: Event): void => {
      if (searchQuery) {
        e.preventDefault()
        setSearchQuery('')
        searchInputRef.current?.focus()
      }
    }
    window.addEventListener('cf-settings-search-escape', onEscape)
    return () => window.removeEventListener('cf-settings-search-escape', onEscape)
  }, [searchQuery])

  const goToSearchMatch = useCallback(
    (direction: 1 | -1): void => {
      const ranges = searchRangesRef.current
      const total = ranges.length
      if (total === 0) return
      const next = (((searchCurrentMatchRef.current - 1 + direction) % total) + total) % total
      setSearchMatchPosition(next + 1)
    },
    [setSearchMatchPosition]
  )

  const focusSettingsSearch = useCallback((): void => {
    searchInputRef.current?.focus()
    searchInputRef.current?.select()
  }, [])

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter') {
      e.preventDefault()
      goToSearchMatch(e.shiftKey ? -1 : 1)
    } else if (e.key === 'ArrowDown' && searchOtherTabsList.length > 0) {
      e.preventDefault()
      tabChipsRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    }
  }

  // ─── End settings search ──────────────────────────────────────────────────

  const fetchAutoBackups = useCallback(async () => {
    // The loading flag is set after the first await so entering the Backups tab
    // does not trigger a synchronous cascade from the effect that calls this.
    const pending = window.api.listAutoBackups()
    setLoadingAutoBackups(true)
    try {
      const list = await pending
      setAutoBackupsList(list)
    } catch {
      setAutoBackupsList([])
    } finally {
      setLoadingAutoBackups(false)
    }
  }, [])

  // A focus request can arrive before this panel renders: pick the tab here.
  if (settingsFocusField === 'userName' && activeTab !== 'general') {
    setActiveTab('general')
  }
  if (settingsFocusField === 'maintenance' && activeTab !== 'backupMaintenance') {
    setActiveTab('backupMaintenance')
  }

  useEffect(() => {
    if (settingsFocusField === 'userName') {
      const frame = window.requestAnimationFrame(() => {
        userNameInputRef.current?.focus()
        userNameInputRef.current?.select()
        useUIStore.setState({ settingsFocusField: null })
      })
      return () => window.cancelAnimationFrame(frame)
    }

    if (settingsFocusField === 'maintenance') {
      const timer = setTimeout(() => {
        maintenanceCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        useUIStore.setState({ settingsFocusField: null })
      }, 100)
      return () => clearTimeout(timer)
    }

    return undefined
  }, [settingsFocusField])

  // Loading the backup list when the tab opens is real effect work (it talks to
  // the main process), but the first state update must not happen while the
  // effect body is still running.
  useEffect(() => {
    if (activeTab !== 'backupMaintenance') return
    const timer = setTimeout(() => void fetchAutoBackups(), 0)
    return () => clearTimeout(timer)
  }, [activeTab, fetchAutoBackups])

  const localRef = useRef(local)
  const saveGen = useRef(0)
  // Coalesces debounced edits and flushes them if the panel closes first.
  const debouncedSave = useRef(createPendingSave())
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const peekTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const startPeeking = useCallback((target: HTMLElement) => {
    const overlay = target.closest('.panel-overlay')
    if (!overlay) return

    overlay.classList.add('is-peeking')
    if (peekTimer.current) clearTimeout(peekTimer.current)

    peekTimer.current = setTimeout(() => {
      overlay.classList.remove('is-peeking')
    }, 1200)

    const stopPeeking = (): void => {
      if (peekTimer.current) clearTimeout(peekTimer.current)
      peekTimer.current = setTimeout(() => {
        overlay.classList.remove('is-peeking')
      }, 120)
      window.removeEventListener('pointerup', stopPeeking)
      window.removeEventListener('mouseup', stopPeeking)
      window.removeEventListener('touchend', stopPeeking)
      window.removeEventListener('pointercancel', stopPeeking)
    }

    window.addEventListener('pointerup', stopPeeking)
    window.addEventListener('mouseup', stopPeeking)
    window.addEventListener('touchend', stopPeeking)
    window.addEventListener('pointercancel', stopPeeking)
  }, [])

  useEffect(() => {
    return () => {
      if (peekTimer.current) clearTimeout(peekTimer.current)
      document
        .querySelectorAll('.panel-overlay.is-peeking')
        .forEach((el) => el.classList.remove('is-peeking'))
    }
  }, [])

  useEffect(() => {
    localRef.current = local
  }, [local])

  useEffect(() => {
    const incoming = settings.notifications.feedFilters ?? []
    setLocal((prev) => {
      const current = prev.notifications.feedFilters ?? []
      if (incoming.length === current.length && incoming.every((id) => current.includes(id))) {
        return prev
      }
      const next = {
        ...prev,
        notifications: { ...prev.notifications, feedFilters: incoming }
      }
      localRef.current = next
      return next
    })
  }, [settings.notifications.feedFilters])

  useEffect(() => {
    // The ref is created once, so the cleanup can flush this exact object.
    const pendingSave = debouncedSave.current
    window.api.getDisplays().then((raw: DisplayInfo[]) => {
      setDisplays(
        raw.map((d) => ({
          id: d.id,
          index: d.index,
          bounds: d.bounds,
          isPrimary: d.isPrimary
        }))
      )
    })
    return () => {
      pendingSave.flush()
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current)
    }
  }, [])

  useEffect(() => {
    window.api
      .getVersions()
      .then((versions) => setAppVersion((versions as AppVersionInfo).app))
      .catch(() => setAppVersion(''))
  }, [])

  useEffect(() => {
    window.api
      .detectBrowsers?.()
      .then((list) => {
        if (Array.isArray(list)) setDetectedBrowsers(list)
      })
      .catch(() => {})
  }, [])

  const persist = useCallback(
    (next: AppSettings, debounceMs = 0) => {
      setLocal(next)
      localRef.current = next

      const run = async (): Promise<void> => {
        const toSave = localRef.current
        const gen = ++saveGen.current

        // Only show "Saving…" if the write actually takes a moment — fast IPC
        // saves would otherwise flash and look like a glitch before "Saved".
        const slowTimer = setTimeout(() => {
          if (gen === saveGen.current) setSaveStatus('saving')
        }, 450)

        try {
          await save(toSave)
          clearTimeout(slowTimer)
          if (gen !== saveGen.current) return
          setSaveStatus('saved')
          setSavePulse((p) => p + 1)
          if (feedbackTimer.current) clearTimeout(feedbackTimer.current)
          feedbackTimer.current = setTimeout(() => {
            if (gen === saveGen.current) {
              setSaveStatus('idle')
              setSavePulse(0)
            }
          }, 2200)
        } catch {
          clearTimeout(slowTimer)
          if (gen !== saveGen.current) return
          setSaveStatus('error')
          if (feedbackTimer.current) clearTimeout(feedbackTimer.current)
          feedbackTimer.current = setTimeout(() => {
            if (gen === saveGen.current) setSaveStatus('idle')
          }, 2500)
        }
      }

      if (debounceMs > 0) {
        // Keep current feedback stable while coalescing slider/number edits.
        debouncedSave.current.schedule(() => void run(), debounceMs)
      } else {
        // An immediate save supersedes any edit still waiting in the debounce.
        debouncedSave.current.cancel()
        void run()
      }
    },
    [save]
  )

  const update = (partial: Partial<AppSettings>, debounceMs = 0): void => {
    persist({ ...localRef.current, ...partial }, debounceMs)
  }

  const handleUserNameKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key !== 'Enter') return

    e.preventDefault()
    update({ userName: e.currentTarget.value.trim() })
    closeAfterNameConfirmRef.current = true
    window.requestAnimationFrame(() => panelRef.current?.focus())
  }

  const handlePanelKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'f') {
      e.preventDefault()
      e.stopPropagation()
      focusSettingsSearch()
      return
    }
    if (e.key !== 'Enter' || e.defaultPrevented || !closeAfterNameConfirmRef.current) return

    e.preventDefault()
    closeAfterNameConfirmRef.current = false
    closePanel()
  }

  const handleOpenAbout = (): void => {
    closePanel()
    window.setTimeout(() => openPanel('about'), 220)
  }

  const updateNotif = (partial: Partial<AppSettings['notifications']>, debounceMs = 0): void => {
    const cur = localRef.current
    persist({ ...cur, notifications: { ...cur.notifications, ...partial } }, debounceMs)
  }

  const previewNow = (playSound = true): void => {
    void window.api.previewNotification(localRef.current.notifications, playSound)
  }
  const notifSizeDirtyRef = useRef(false)
  const flushNotifSizePreview = (): void => {
    if (!notifSizeDirtyRef.current) return
    notifSizeDirtyRef.current = false
    previewNow(false)
  }

  const handleAddPriorityKeyword = (e?: React.FormEvent): void => {
    if (e) e.preventDefault()
    const val = newPriorityInput.trim()
    if (!val) return
    const current = local.filters?.priorityKeywords ?? []
    if (current.some((k) => normalizeSearchText(k) === normalizeSearchText(val))) {
      setPriorityKeywordError(true)
      return
    }
    const next = [...current, val]
    update({ filters: { ...(local.filters || DEFAULT_SETTINGS.filters), priorityKeywords: next } })
    setPriorityKeywordError(false)
    setNewPriorityInput('')
  }

  const handleRemovePriorityKeyword = (keyword: string): void => {
    const current = local.filters?.priorityKeywords ?? []
    const next = current.filter((k) => k !== keyword)
    update({ filters: { ...(local.filters || DEFAULT_SETTINGS.filters), priorityKeywords: next } })
  }

  const handleAddMuteKeyword = (e?: React.FormEvent): void => {
    if (e) e.preventDefault()
    const val = newMuteInput.trim()
    if (!val) return
    const current = local.filters?.muteKeywords ?? []
    if (current.some((k) => normalizeSearchText(k) === normalizeSearchText(val))) {
      setMuteKeywordError(true)
      return
    }
    const next = [...current, val]
    update({ filters: { ...(local.filters || DEFAULT_SETTINGS.filters), muteKeywords: next } })
    setMuteKeywordError(false)
    setNewMuteInput('')
  }

  const handleRemoveMuteKeyword = (keyword: string): void => {
    const current = local.filters?.muteKeywords ?? []
    const next = current.filter((k) => k !== keyword)
    update({ filters: { ...(local.filters || DEFAULT_SETTINGS.filters), muteKeywords: next } })
  }

  const handleMuteActionChange = (action: 'hide' | 'autoRead'): void => {
    update({ filters: { ...(local.filters || DEFAULT_SETTINGS.filters), muteAction: action } })
  }

  const toggleIgnoredFeed = (feedId: string): void => {
    const current = localRef.current.notifications.feedFilters ?? []
    const feedFilters = current.includes(feedId)
      ? current.filter((id) => id !== feedId)
      : [...current, feedId]
    updateNotif({ feedFilters })
  }

  const ignoredFeedGroups = (() => {
    const sortedFolders = [...folders].sort((a, b) => a.name.localeCompare(b.name))
    const sortedFeeds = [...feeds].sort((a, b) => a.title.localeCompare(b.title))
    const groups: { id: string; name: string; feeds: typeof sortedFeeds }[] = []
    for (const folder of sortedFolders) {
      const inFolder = sortedFeeds.filter((f) => f.folderId === folder.id)
      if (inFolder.length > 0) groups.push({ id: folder.id, name: folder.name, feeds: inFolder })
    }
    const unfiled = sortedFeeds.filter((f) => !f.folderId)
    if (unfiled.length > 0) {
      groups.push({ id: '', name: t.addFeed.noFolder, feeds: unfiled })
    }
    return groups
  })()
  const mutedCount = (local.notifications.feedFilters ?? []).length

  const updateShortcuts = (shortcuts: KeyboardShortcuts): void => {
    persist({ ...localRef.current, shortcuts })
  }

  const handleExportBackup = async (): Promise<void> => {
    const result = await window.api.exportBackup()
    if (result.ok) {
      await alert({
        title: t.settings.backup.dialogs.exportSuccessTitle,
        message: t.settings.backup.dialogs.exportSuccessMsg,
        variant: 'success'
      })
    }
  }

  const handleImportBackup = async (): Promise<void> => {
    const confirmed = await confirm({
      title: t.settings.backup.dialogs.importTitle,
      message: t.settings.backup.dialogs.importMsg,
      confirmText: t.settings.backup.dialogs.importBtn,
      cancelText: t.sidebar.cancel,
      variant: 'warning'
    })
    if (!confirmed) return
    setImporting(true)
    const result = await window.api.importBackup()
    setImporting(false)
    if (result.ok) {
      await alert({
        title: t.settings.backup.dialogs.importSuccessTitle,
        message: t.settings.backup.dialogs.importSuccessMsg,
        variant: 'success'
      })
      window.location.reload()
    } else if (result.error) {
      await alert({
        title: t.settings.backup.dialogs.importFailTitle,
        message: t.settings.backup.dialogs.importFailMsg.replace('{error}', result.error),
        variant: 'error'
      })
    }
  }

  const handleRunAutoBackup = async (): Promise<void> => {
    setRunningAutoBackup(true)
    try {
      const result = await window.api.runAutoBackup()
      if (result.ok) {
        await alert({
          title: t.settings.autoBackup.dialogs.runSuccessTitle,
          message: t.settings.autoBackup.dialogs.runSuccessMsg,
          variant: 'success'
        })
        const updated = await window.api.getSettings()
        setLocal(updated)
        localRef.current = updated
        await fetchAutoBackups()
      } else {
        await alert({
          title: t.settings.autoBackup.dialogs.runFailTitle,
          message: t.settings.autoBackup.dialogs.runFailMsg.replace(
            '{error}',
            result.error || 'Unknown error'
          ),
          variant: 'error'
        })
      }
    } finally {
      setRunningAutoBackup(false)
    }
  }

  const handlePickBackupFolder = async (): Promise<void> => {
    const folder = await window.api.pickBackupFolder()
    if (folder) {
      const nextBackup = {
        ...(local.autoBackup || DEFAULT_SETTINGS.autoBackup),
        customPath: folder
      }
      update({ autoBackup: nextBackup })
      setTimeout(() => void fetchAutoBackups(), 100)
    }
  }

  const handleResetBackupFolder = (): void => {
    const nextBackup = { ...(local.autoBackup || DEFAULT_SETTINGS.autoBackup), customPath: '' }
    update({ autoBackup: nextBackup })
    setTimeout(() => void fetchAutoBackups(), 100)
  }

  const handleOpenBackupFolder = async (): Promise<void> => {
    await window.api.openBackupFolder()
  }

  const handleRestoreAutoBackup = async (item: AutoBackupFileInfo): Promise<void> => {
    const confirmed = await confirm({
      title: t.settings.autoBackup.dialogs.restoreConfirmTitle,
      message: t.settings.autoBackup.dialogs.restoreConfirmMsg.replace('{file}', item.filename),
      confirmText: t.settings.autoBackup.restoreBtn,
      cancelText: t.sidebar.cancel,
      variant: 'warning'
    })
    if (!confirmed) return

    setActionFile(item.filePath)
    const result = await window.api.restoreAutoBackup(item.filePath)
    setActionFile(null)

    if (result.ok) {
      await alert({
        title: t.settings.autoBackup.dialogs.restoreSuccessTitle,
        message: t.settings.autoBackup.dialogs.restoreSuccessMsg,
        variant: 'success'
      })
      window.location.reload()
    } else {
      await alert({
        title: t.settings.autoBackup.dialogs.restoreFailTitle,
        message: t.settings.autoBackup.dialogs.restoreFailMsg.replace(
          '{error}',
          result.error || 'Unknown error'
        ),
        variant: 'error'
      })
    }
  }

  const handleDeleteAutoBackup = async (item: AutoBackupFileInfo): Promise<void> => {
    const confirmed = await confirm({
      title: t.settings.autoBackup.dialogs.deleteConfirmTitle,
      message: t.settings.autoBackup.dialogs.deleteConfirmMsg.replace('{file}', item.filename),
      confirmText: t.settings.autoBackup.deleteBtn,
      cancelText: t.sidebar.cancel,
      variant: 'danger'
    })
    if (!confirmed) return

    setActionFile(item.filePath)
    const result = await window.api.deleteAutoBackup(item.filePath)
    setActionFile(null)

    if (result.ok) {
      await fetchAutoBackups()
    } else {
      await alert({
        title: t.settings.autoBackup.dialogs.deleteFailTitle,
        message: t.settings.autoBackup.dialogs.deleteFailMsg.replace(
          '{error}',
          result.error || 'Unknown error'
        ),
        variant: 'error'
      })
    }
  }

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  }

  const formatBackupTime = (timestamp: number | null | undefined): string => {
    if (!timestamp) return t.settings.autoBackup.status.never
    const d = new Date(timestamp)
    return d.toLocaleString(intlLocale(local.language), {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const handleImportOpml = async (): Promise<void> => {
    setOpmlImporting(true)
    try {
      const result = (await window.api.importOpml()) as { canceled?: boolean; added?: number }
      if (result.canceled) return

      await loadAll()
      await alert({
        title: t.settings.backupData.opmlImportSuccessTitle,
        message: plural(
          pluralFamily(t.settings.backupData, 'opmlImportSuccessMsg'),
          result.added ?? 0,
          language
        ),
        variant: 'success'
      })
    } catch (error) {
      await alert({
        title: t.settings.backupData.opmlImportFailTitle,
        message: t.settings.backupData.opmlImportFailMsg.replace(
          '{error}',
          error instanceof Error ? error.message : String(error)
        ),
        variant: 'error'
      })
    } finally {
      setOpmlImporting(false)
    }
  }

  const handleExportOpml = async (): Promise<void> => {
    try {
      const result = (await window.api.exportOpml()) as { canceled?: boolean; ok?: boolean }
      if (result.canceled || !result.ok) return

      await alert({
        title: t.settings.backupData.opmlExportSuccessTitle,
        message: t.settings.backupData.opmlExportSuccessMsg,
        variant: 'success'
      })
    } catch (error) {
      await alert({
        title: t.settings.backupData.opmlExportFailTitle,
        message: t.settings.backupData.opmlExportFailMsg.replace(
          '{error}',
          error instanceof Error ? error.message : String(error)
        ),
        variant: 'error'
      })
    }
  }

  const handleResetSettings = async (): Promise<void> => {
    const confirmed = await confirm({
      title: t.settings.backupData.resetSettingsConfirmTitle,
      message: t.settings.backupData.resetSettingsConfirmMsg,
      confirmText: t.settings.backupData.resetSettingsConfirmBtn,
      cancelText: t.sidebar.cancel,
      variant: 'danger'
    })
    if (!confirmed) return

    try {
      const next = structuredClone(DEFAULT_SETTINGS)
      setLocal(next)
      localRef.current = next
      await save(next)
      window.location.reload()
    } catch (error) {
      await alert({
        title: t.settings.backupData.resetSettingsFailTitle,
        message: t.settings.backupData.resetSettingsFailMsg.replace(
          '{error}',
          error instanceof Error ? error.message : String(error)
        ),
        variant: 'error'
      })
    }
  }

  const handleDeleteAllFeeds = async (): Promise<void> => {
    if (feeds.length === 0) return

    const confirmed = await confirm({
      title: t.settings.backupData.deleteFeedsConfirmTitle,
      message: plural(
        pluralFamily(t.settings.backupData, 'deleteFeedsConfirmMsg'),
        feeds.length,
        language
      ),
      confirmText: t.settings.backupData.deleteFeedsConfirmBtn,
      cancelText: t.sidebar.cancel,
      variant: 'danger'
    })
    if (!confirmed) return

    try {
      const result = await deleteAllFeeds()
      await alert({
        title: t.settings.backupData.deleteFeedsSuccessTitle,
        message: plural(
          pluralFamily(t.settings.backupData, 'deleteFeedsSuccessMsg'),
          result.deleted,
          language
        ),
        variant: 'success'
      })
      window.location.reload()
    } catch (error) {
      await alert({
        title: t.settings.backupData.deleteFeedsFailTitle,
        message: t.settings.backupData.deleteFeedsFailMsg.replace(
          '{error}',
          error instanceof Error ? error.message : String(error)
        ),
        variant: 'error'
      })
    }
  }

  const positionCells: Array<{
    id: AppSettings['notifications']['position'] | null
    dot: 'tl' | 'tc' | 'tr' | 'bl' | 'bc' | 'br' | 'center' | null
  }> = [
    { id: 'top-left', dot: 'tl' },
    { id: 'top-center', dot: 'tc' },
    { id: 'top-right', dot: 'tr' },
    { id: null, dot: null },
    { id: null, dot: 'center' },
    { id: null, dot: null },
    { id: 'bottom-left', dot: 'bl' },
    { id: 'bottom-center', dot: 'bc' },
    { id: 'bottom-right', dot: 'br' }
  ]

  const navItems: Array<{ id: ActiveTab; label: string; Icon: typeof Bell }> = [
    { id: 'general', label: t.settings.tabs.general, Icon: Sliders },
    { id: 'appearance', label: t.settings.tabs.appearance, Icon: Palette },
    { id: 'filters', label: t.settings.tabs.filters, Icon: Filter },
    { id: 'notifications', label: t.settings.tabs.notifications, Icon: Bell },
    { id: 'keyboard', label: t.settings.tabs.keyboard, Icon: Keyboard },
    { id: 'backupMaintenance', label: t.settings.tabs.backupMaintenance, Icon: Database }
  ]
  const activeNavItem = navItems.find((item) => item.id === activeTab) ?? navItems[0]

  // Switching tabs lands at the top of the new tab instead of wherever the
  // previous tab happened to be scrolled to.
  const handleTabSelect = (id: ActiveTab): void => {
    setActiveTab(id)
    contentRef.current?.scrollTo({ top: 0 })
  }

  const themes: Array<{ id: AppSettings['theme']; label: string }> = [
    { id: 'dark', label: t.settings.general.themes.dark },
    { id: 'grayscale', label: t.settings.general.themes.grayscale },
    { id: 'light', label: t.settings.general.themes.light }
  ]

  const settingsTabContext: SettingsTabContext = {
    local,
    settings,
    t,
    language,
    feeds,
    folders,
    loadAll,
    openPanel,
    update,
    updateNotif,
    persist,
    updateShortcuts,
    localRef,
    confirm,
    alert,
    userNameInputRef,
    handleUserNameKeyDown,
    detectedBrowsers,
    themes,
    peekTimer,
    startPeeking,
    newPriorityInput,
    setNewPriorityInput,
    newMuteInput,
    setNewMuteInput,
    priorityKeywordError,
    setPriorityKeywordError,
    muteKeywordError,
    setMuteKeywordError,
    handleAddPriorityKeyword,
    handleRemovePriorityKeyword,
    handleAddMuteKeyword,
    handleRemoveMuteKeyword,
    handleMuteActionChange,
    numericErrors,
    setNumericError,
    displays,
    testing,
    setTesting,
    previewNow,
    flushNotifSizePreview,
    notifSizeDirtyRef,
    toggleIgnoredFeed,
    ignoredFeedGroups,
    mutedCount,
    positionCells,
    maintenanceCardRef,
    importing,
    opmlImporting,
    runningAutoBackup,
    actionFile,
    autoBackupsList,
    loadingAutoBackups,
    isCleaning,
    setIsCleaning,
    cleanupStatus,
    setCleanupStatus,
    cleanupError,
    setCleanupError,
    handleExportBackup,
    handleImportBackup,
    handleRunAutoBackup,
    handlePickBackupFolder,
    handleResetBackupFolder,
    handleOpenBackupFolder,
    handleRestoreAutoBackup,
    handleDeleteAutoBackup,
    handleImportOpml,
    handleExportOpml,
    handleResetSettings,
    handleDeleteAllFeeds,
    formatFileSize,
    formatBackupTime,
    appVersion
  }

  const statusVisible = saveStatus !== 'idle'
  const statusClass = saveStatus === 'saved' ? 'is-saved' : saveStatus === 'error' ? 'is-error' : ''
  const statusText =
    saveStatus === 'saving'
      ? t.settings.saving
      : saveStatus === 'saved'
        ? t.settings.saved
        : saveStatus === 'error'
          ? t.settings.saveError
          : ''

  return (
    <div
      ref={panelRef}
      className="panel settings-panel"
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      onKeyDown={handlePanelKeyDown}
    >
      <div className="settings-layout">
        <aside className="settings-nav">
          <div className="settings-nav-title">
            <span className="settings-nav-title-ico" aria-hidden="true">
              <Settings size={14} strokeWidth={2.1} />
            </span>
            <span className="settings-nav-title-text" id="settings-title">
              {t.settings.title}
            </span>
          </div>
          <div className="settings-nav-search">
            <Search size={12} aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              data-settings-search="true"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={t.settings.search.placeholder}
              aria-label={t.settings.search.placeholder}
              spellCheck={false}
            />
            {searchQuery.trim() && searchMatchCount > 0 && (
              <span className="settings-nav-search-count">
                {searchCurrentMatch}/{searchMatchCount}
              </span>
            )}
            {searchQuery && (
              <button
                type="button"
                className="settings-nav-search-clear"
                aria-label={t.settings.search.clear}
                onClick={() => setSearchQuery('')}
              >
                <X size={11} />
              </button>
            )}
          </div>
          {searchOtherTabsList.length > 0 && (
            <div className="settings-nav-search-tabs" ref={tabChipsRef}>
              <span className="settings-nav-search-tabs-label">{t.settings.search.otherTabs}</span>
              {searchOtherTabsList.map((hit) => (
                <button
                  key={hit.id}
                  type="button"
                  className="settings-nav-search-tab"
                  onClick={() => handleTabSelect(hit.id)}
                >
                  <span>{hit.label}</span>
                  <span className="count">{hit.count}</span>
                </button>
              ))}
            </div>
          )}
          {searchQuery.trim() && searchMatchCount === 0 && searchOtherTabsList.length === 0 && (
            <div className="settings-nav-search-empty">{t.settings.search.noMatches}</div>
          )}
          <div
            className="settings-nav-items"
            onKeyDown={(e) => moveListFocus(e, '.settings-nav-btn', 'vertical')}
          >
            {navItems.map((item) => {
              if (searchMatchedTabs && !searchMatchedTabs.has(item.id) && item.id !== activeTab) {
                return null
              }
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`settings-nav-btn${activeTab === item.id ? ' active' : ''}`}
                  aria-current={activeTab === item.id || undefined}
                  onClick={() => handleTabSelect(item.id)}
                  style={{ ['--nav-accent' as string]: TAB_META[item.id].accent }}
                >
                  <span className="settings-nav-ico" aria-hidden="true">
                    <item.Icon size={14} strokeWidth={2.1} />
                  </span>
                  <span className="settings-nav-label">{item.label}</span>
                </button>
              )
            })}
          </div>
          <div className="settings-nav-footer">
            {savePulse > 0 && (
              <span key={savePulse} className="settings-save-separator-pulse" aria-hidden="true" />
            )}
            <div
              aria-live="polite"
              className={`settings-save-status${statusVisible ? ' is-visible' : ''} ${statusClass}`.trim()}
            >
              {statusVisible && <span className="settings-save-dot" />}
              {statusText}
            </div>
            <button
              type="button"
              className="btn btn-secondary settings-nav-close"
              onClick={closePanel}
            >
              {t.settings.close}
              <kbd className="modal-key">Esc</kbd>
            </button>
          </div>
        </aside>

        <div className="settings-content" ref={contentRef}>
          <SettingsTabIntro
            icon={activeNavItem.Icon}
            title={activeNavItem.label}
            description={t.settings.tabIntros[activeTab]}
            accent={TAB_META[activeTab].accent}
          />
          {searchQuery.trim() && searchMatchCount === 0 && (
            <div className="settings-content-empty" data-settings-empty="true" role="status">
              {t.settings.search.noMatches}
            </div>
          )}

          {activeTab === 'general' && <GeneralSettingsTab ctx={settingsTabContext} />}

          {activeTab === 'appearance' && <AppearanceSettingsTab ctx={settingsTabContext} />}

          {activeTab === 'filters' && <FiltersSettingsTab ctx={settingsTabContext} />}

          {activeTab === 'notifications' && <NotificationsSettingsTab ctx={settingsTabContext} />}

          {activeTab === 'keyboard' && <KeyboardSettingsTab ctx={settingsTabContext} />}

          {activeTab === 'backupMaintenance' && (
            <BackupMaintenanceSettingsTab ctx={settingsTabContext} />
          )}
        </div>
      </div>
      <footer className="settings-app-footer">
        <Tooltip label={t.topBar.about} placement="top">
          <button type="button" className="settings-footer-brand" onClick={handleOpenAbout}>
            <span className="settings-footer-brand-line">
              <BrandIcon size={16} className="settings-footer-brand-icon" />
              <span>
                <BrandWordmark className="settings-footer-wordmark" />{' '}
                <span className="settings-footer-version">v{appVersion || '1.20.0'}</span>
              </span>
            </span>
            <span className="settings-footer-copyright">© 2026 CyberGems</span>
          </button>
        </Tooltip>
      </footer>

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

      <AlertDialog
        isOpen={alertState.isOpen}
        title={alertState.title}
        message={alertState.message}
        confirmText={alertState.confirmText}
        variant={alertState.variant}
        onClose={handleClose}
      />
    </div>
  )
}
