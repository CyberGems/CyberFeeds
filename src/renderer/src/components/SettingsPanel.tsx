import { useState, useEffect, useMemo, useRef, useCallback, useId, type KeyboardEvent } from 'react'
import {
  Settings,
  Bell,
  Sliders,
  Palette,
  Database,
  Zap,
  Stethoscope,
  Keyboard,
  X,
  Upload,
  Download,
  FolderOpen,
  RotateCcw,
  Trash2,
  Languages,
  RefreshCw,
  Search,
  ExternalLink,
  Power,
  LayoutDashboard,
  Type,
  Clock,
  Volume2,
  BellOff,
  Save,
  Wrench,
  Monitor,
  BookOpen,
  Sparkles,
  Filter,
  Ban,
  Star,
  Plus,
  ShieldCheck,
  History,
  HardDrive,
  Layers,
  CheckCircle,
  AlertTriangle
} from 'lucide-react'
import { useUIStore } from '../store/ui.store'
import { useSettingsStore } from '../store/settings.store'
import { TINTS, type TintId } from '@shared/tints'
import { useTabsStore } from '../store/tabs.store'
import { useConfirm } from '../hooks/useConfirm'
import { moveListFocus } from '../lib/keyboard-nav'
import { useAlert } from '../hooks/useAlert'
import { useModalFocus } from '../hooks/useModalFocus'
import ConfirmDialog from './ConfirmDialog'
import AlertDialog from './AlertDialog'
import Tooltip from './Tooltip'
import Toggle from './Toggle'
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type KeyboardShortcuts,
  type AutoBackupFileInfo,
  type AutoBackupFrequency,
  type CleanupScope
} from '../types'
import { applyTint } from '../lib/apply-tint'
import { createPendingSave } from '../lib/pending-save'
import { useTranslation } from '../hooks/useTranslation'
import {
  DEFAULT_LANGUAGE,
  intlLocale,
  isSupportedLanguage,
  LANGUAGE_OPTIONS
} from '@shared/languages'
import { useFeedsStore } from '../store/feeds.store'
import { useArticlesStore } from '../store/articles.store'
import { normalizeSearchText } from '@shared/search-text'
import { FeedFavicon } from './ArticleList'
import {
  INTERFACE_SCALE_MAX,
  INTERFACE_SCALE_MIN,
  INTERFACE_SCALE_STEP,
  interfaceScaleToZoomFactor,
  normalizeInterfaceScale
} from '@shared/interface-scale'
import {
  DEFAULT_NOTIFICATION_DURATION_MS,
  DEFAULT_NOTIFICATION_SCALE,
  DEFAULT_NOTIFICATION_WIDTH,
  NOTIFICATION_SCALE_MAX,
  NOTIFICATION_SCALE_MIN,
  NOTIFICATION_SCALE_STEP,
  NOTIFICATION_WIDTH_MAX,
  NOTIFICATION_WIDTH_MIN,
  NOTIFICATION_WIDTH_STEP,
  normalizeNotificationScale,
  normalizeNotificationWidth
} from '@shared/notification-size'
import { normalizeKey, isValidAccelerator, BUILTIN_SHORTCUTS } from '@shared/shortcuts'
import { plural, pluralFamily } from '@shared/plural'
import logoPng from '../../../../resources/icon.png'

interface DisplayInfo {
  id: number
  index: number
  bounds: { x: number; y: number; width: number; height: number }
  isPrimary?: boolean
}

/* Display names come from the catalog so they follow the interface language. */
function displayName(
  display: DisplayInfo,
  labels: { displayLabel: string; displayLabelPrimary: string }
): string {
  const template = display.isPrimary ? labels.displayLabelPrimary : labels.displayLabel
  return template
    .replace('{index}', String(display.index))
    .replace('{width}', String(display.bounds.width))
    .replace('{height}', String(display.bounds.height))
}

interface AppVersionInfo {
  app: string
}

type ActiveTab =
  'general' | 'appearance' | 'filters' | 'notifications' | 'keyboard' | 'backupMaintenance'
type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

/* Settings sections keep their own hue as a restrained icon accent. */
const TAB_META: Record<ActiveTab, { accent: string }> = {
  general: { accent: '#58a6ff' },
  appearance: { accent: '#a371f7' },
  filters: { accent: '#f778ba' },
  notifications: { accent: '#3fb950' },
  keyboard: { accent: '#39c5cf' },
  backupMaintenance: { accent: '#d29922' }
}

function CardTitle({
  icon: Icon,
  accent,
  children,
  danger,
  badge
}: {
  icon: typeof Bell
  accent: string
  children: React.ReactNode
  danger?: boolean
  badge?: React.ReactNode
}): JSX.Element {
  const color = danger ? 'var(--red)' : accent
  return (
    <h3 className="settings-card-title">
      <span
        className="settings-card-ico"
        aria-hidden="true"
        style={{ ['--card-accent' as string]: color }}
      >
        <Icon size={13} strokeWidth={2.2} />
      </span>
      <span>{children}</span>
      {badge}
    </h3>
  )
}

function SettingsTabIntro({
  icon: Icon,
  title,
  description,
  accent
}: {
  icon: typeof Bell
  title: string
  description: string
  accent: string
}): JSX.Element {
  return (
    <header className="settings-tab-intro" style={{ ['--intro-accent' as string]: accent }}>
      <span className="settings-tab-intro-icon" aria-hidden="true">
        <Icon size={17} strokeWidth={2.1} />
      </span>
      <div className="settings-tab-intro-copy">
        <h2 className="settings-tab-intro-title">{title}</h2>
        <p className="settings-tab-intro-description">{description}</p>
      </div>
    </header>
  )
}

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

function findShortcutConflict(
  currentKey: string,
  accelerator: string,
  shortcuts: KeyboardShortcuts
): 'configurable' | 'builtin' | null {
  if (!accelerator) return null
  const cleanAcc = accelerator.trim().toLowerCase()
  if (BUILTIN_SHORTCUTS.has(cleanAcc)) {
    return 'builtin'
  }
  for (const [key, val] of Object.entries(shortcuts)) {
    const s = val as KeyboardShortcuts[keyof KeyboardShortcuts]
    if (key !== currentKey && s.enabled && s.accelerator.trim().toLowerCase() === cleanAcc) {
      return 'configurable'
    }
  }
  return null
}

interface HotkeyRecorderProps {
  actionKey: string
  value: string
  onChange: (newValue: string) => void
  shortcuts: KeyboardShortcuts
  t: ReturnType<typeof useTranslation>['t']
  label: string
}

function HotkeyRecorder({
  actionKey,
  value,
  onChange,
  shortcuts,
  t,
  label
}: HotkeyRecorderProps): JSX.Element {
  const [recording, setRecording] = useState(false)
  const [tempValue, setTempValue] = useState('')
  const [formatError, setFormatError] = useState(false)
  const errorId = useId()

  const formatDisplay = (val: string): string => {
    if (!val) return t.settings.keyboard.empty
    return val
      .replace(/CommandOrControl/g, 'Ctrl')
      .replace(/CmdOrCtrl/g, 'Ctrl')
      .replace(/Control/g, 'Ctrl')
      .replace(/Meta/g, 'Win')
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    e.preventDefault()
    e.stopPropagation()

    const key = e.key
    if (key === 'Escape') {
      setRecording(false)
      setFormatError(false)
      e.currentTarget.blur()
      return
    }

    if (
      (key === 'Backspace' || key === 'Delete') &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.shiftKey &&
      !e.metaKey
    ) {
      onChange('')
      setRecording(false)
      setFormatError(false)
      e.currentTarget.blur()
      return
    }

    const isModifier = ['Control', 'Shift', 'Alt', 'Meta'].includes(key)
    const parts: string[] = []
    if (e.ctrlKey) parts.push('Ctrl')
    if (e.shiftKey) parts.push('Shift')
    if (e.altKey) parts.push('Alt')
    if (e.metaKey) parts.push('Cmd')

    if (!isModifier) {
      const normalized = normalizeKey(key, e.code)
      const hasModifier = parts.length > 0
      const isFunctionKey = /^F[1-9][0-9]?$/i.test(normalized)
      const isSystemReserved = e.altKey && (normalized === 'F4' || key === 'F4')

      if ((!hasModifier && !isFunctionKey) || isSystemReserved) {
        setFormatError(true)
        setTempValue(parts.length > 0 ? parts.join('+') + ' + ' + normalized : normalized)
        return
      }

      setFormatError(false)
      if (normalized) parts.push(normalized)
      onChange(parts.join('+'))
      setRecording(false)
      e.currentTarget.blur()
    } else {
      setFormatError(false)
      setTempValue(parts.join('+') + ' + …')
    }
  }

  const conflictType = findShortcutConflict(actionKey, value, shortcuts)
  const hasConflict = !!conflictType
  const hasFormatIssue = formatError || (Boolean(value) && !isValidAccelerator(value))

  let inputClass = 'form-input hotkey-input'
  if (recording) inputClass += ' is-recording'
  else if (hasConflict || hasFormatIssue) inputClass += ' has-conflict'
  else if (value) inputClass += ' has-value'
  else inputClass += ' is-empty'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
      <Tooltip
        label={value ? formatDisplay(value) : t.settings.keyboard.emptyHint}
        placement="bottom"
      >
        <input
          type="text"
          className={inputClass}
          readOnly
          aria-label={label}
          aria-invalid={hasFormatIssue || Boolean(conflictType) || undefined}
          aria-describedby={hasFormatIssue || conflictType ? errorId : undefined}
          value={recording ? tempValue : formatDisplay(value)}
          onFocus={() => {
            setRecording(true)
            setFormatError(false)
            setTempValue(t.settings.keyboard.recording)
          }}
          onBlur={() => {
            setRecording(false)
            setTempValue('')
          }}
          onKeyDown={handleKeyDown}
          placeholder={t.settings.keyboard.accelerator}
        />
      </Tooltip>
      {hasFormatIssue && (
        <span
          id={errorId}
          role="alert"
          style={{
            fontSize: 11.5,
            color: 'var(--orange)',
            marginTop: 4,
            textAlign: 'left',
            display: 'block'
          }}
        >
          {t.settings.keyboard.validation.invalidFormat}
        </span>
      )}
      {!hasFormatIssue && conflictType === 'configurable' && (
        <span
          id={errorId}
          role="alert"
          style={{
            fontSize: 11.5,
            color: 'var(--orange)',
            marginTop: 4,
            textAlign: 'left',
            display: 'block'
          }}
        >
          {t.settings.keyboard.validation.conflict}
        </span>
      )}
      {!hasFormatIssue && conflictType === 'builtin' && (
        <span
          id={errorId}
          role="alert"
          style={{
            fontSize: 11.5,
            color: 'var(--orange)',
            marginTop: 4,
            textAlign: 'left',
            display: 'block'
          }}
        >
          {t.settings.keyboard.validation.builtinConflict}
        </span>
      )}
    </div>
  )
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

          {activeTab === 'general' && (
            <>
              <div className="settings-card">
                <CardTitle icon={Languages} accent={TAB_META.general.accent}>
                  {t.settings.general.language}
                </CardTitle>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <select
                    className="form-select"
                    aria-label={t.settings.general.language}
                    value={local.language || DEFAULT_LANGUAGE}
                    onChange={(e) =>
                      update({
                        language: isSupportedLanguage(e.target.value)
                          ? e.target.value
                          : DEFAULT_LANGUAGE
                      })
                    }
                  >
                    {LANGUAGE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Welcome wizard preview: development only. Production gets the
                  real first-run flow with no preview entry point. */}
              {import.meta.env.DEV && (
                <div className="settings-card">
                  <CardTitle icon={Zap} accent={TAB_META.general.accent}>
                    {t.onboarding.settingsPreviewTitle}
                  </CardTitle>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--text-muted)' }}>
                      {t.onboarding.settingsPreviewHint}
                    </p>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => window.__CYBERFEEDS_SHOW_ONBOARDING_PREVIEW__?.()}
                    >
                      {t.onboarding.settingsPreviewAction}
                    </button>
                  </div>
                </div>
              )}

              <div className="settings-card">
                <CardTitle icon={Sparkles} accent={TAB_META.general.accent}>
                  {t.settings.general.personalizationTitle}
                </CardTitle>
                <div className="form-group" style={{ marginBottom: 14 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 6
                    }}
                  >
                    <label className="form-label" style={{ margin: 0 }} htmlFor="settings-username">
                      {t.settings.general.userName}
                    </label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {Boolean(local.userName && local.userName.trim()) && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => update({ userName: '' })}
                          style={{
                            fontSize: 11,
                            padding: '2px 7px',
                            height: 'auto',
                            color: 'var(--text-muted)'
                          }}
                          title={t.settings.general.leaveNameEmpty}
                        >
                          {t.settings.general.leaveNameEmpty}
                        </button>
                      )}
                      {local.userName !== t.settings.general.defaultUserName && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => update({ userName: t.settings.general.defaultUserName })}
                          style={{
                            fontSize: 11,
                            padding: '2px 7px',
                            height: 'auto',
                            color: 'var(--text-muted)'
                          }}
                          title={t.settings.general.useDefaultUserName}
                        >
                          {t.settings.general.useDefaultUserName}
                        </button>
                      )}
                    </div>
                  </div>
                  <div style={{ position: 'relative' }}>
                    <input
                      ref={userNameInputRef}
                      id="settings-username"
                      className="form-input"
                      type="text"
                      maxLength={40}
                      placeholder={t.settings.general.userNamePlaceholder}
                      value={local.userName ?? ''}
                      onChange={(e) => update({ userName: e.target.value }, 300)}
                      onKeyDown={handleUserNameKeyDown}
                      style={{ paddingRight: local.userName ? 30 : 10 }}
                    />
                    {Boolean(local.userName) && (
                      <button
                        type="button"
                        onClick={() => update({ userName: '' })}
                        style={{
                          position: 'absolute',
                          right: 8,
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                          padding: 2,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: 0.7
                        }}
                        title={t.settings.general.clearName}
                        aria-label={t.settings.general.clearName}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                  <div className="form-hint" style={{ marginTop: 4 }}>
                    {t.settings.general.userNameHint}
                  </div>
                </div>

                <div style={{ borderTop: '1px solid var(--border-muted)', paddingTop: 12 }}>
                  <label
                    className="toggle"
                    style={{
                      margin: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 10,
                      cursor: 'pointer',
                      userSelect: 'none'
                    }}
                  >
                    <Toggle
                      checked={local.showWelcomeGreeting !== false}
                      onChange={(next) => update({ showWelcomeGreeting: next })}
                      label={t.settings.general.showWelcomeGreeting}
                    />
                    <div>
                      <span
                        style={{ fontSize: 13, color: 'var(--text-primary)', display: 'block' }}
                      >
                        {t.settings.general.showWelcomeGreeting}
                      </span>
                      <span className="form-hint" style={{ marginTop: 2, display: 'block' }}>
                        {t.settings.general.showWelcomeGreetingHint}
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              <div className="settings-card">
                <CardTitle icon={RefreshCw} accent={TAB_META.general.accent}>
                  {t.settings.general.pollingTitle}
                </CardTitle>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    marginBottom: 14
                  }}
                >
                  <label
                    htmlFor="settings-polling-interval"
                    style={{ fontSize: 13, color: 'var(--text-primary)' }}
                  >
                    {t.settings.general.pollingInterval}
                  </label>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <input
                      id="settings-polling-interval"
                      className="form-input"
                      style={{ width: 64, textAlign: 'center', padding: '4px 6px' }}
                      type="number"
                      min={1}
                      max={1440}
                      aria-invalid={numericErrors.polling || undefined}
                      aria-describedby={
                        numericErrors.polling ? 'settings-polling-error' : undefined
                      }
                      value={local.pollingInterval}
                      onChange={(e) => {
                        const raw = e.target.value
                        const val = Number(raw)
                        if (raw.trim() === '' || !Number.isFinite(val) || val < 1 || val > 1440) {
                          setNumericError('polling', true)
                          return
                        }
                        setNumericError('polling', false)
                        update({ pollingInterval: Math.round(val) }, 300)
                      }}
                    />
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>min</span>
                  </div>
                </div>
                {numericErrors.polling && (
                  <p
                    id="settings-polling-error"
                    className="settings-field-error"
                    role="alert"
                    style={{ margin: '-8px 0 12px' }}
                  >
                    {t.settings.invalidNumber}
                  </p>
                )}

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                    borderTop: '1px solid var(--border-muted)',
                    paddingTop: 12
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      flexWrap: 'wrap'
                    }}
                  >
                    <label
                      className="toggle"
                      style={{
                        margin: 0,
                        flex: 1,
                        minWidth: 200,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 10,
                        cursor: 'pointer'
                      }}
                    >
                      <Toggle
                        checked={local.fetchOnStartup !== false}
                        onChange={(next) => update({ fetchOnStartup: next })}
                        label={t.settings.general.fetchOnStartup}
                      />
                      <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                        {t.settings.general.fetchOnStartup}
                      </span>
                    </label>
                    <select
                      className="form-select"
                      aria-label={t.settings.general.fetchOnStartup}
                      disabled={local.fetchOnStartup === false}
                      value={local.fetchOnStartupDelay ?? 15}
                      onChange={(e) => update({ fetchOnStartupDelay: Number(e.target.value) })}
                      style={{
                        width: 'auto',
                        minWidth: 140,
                        padding: '4px 8px',
                        fontSize: 12,
                        opacity: local.fetchOnStartup === false ? 0.45 : 1
                      }}
                    >
                      <option value={0}>{t.settings.general.fetchOnStartupDelays.s0}</option>
                      <option value={5}>{t.settings.general.fetchOnStartupDelays.s5}</option>
                      <option value={10}>{t.settings.general.fetchOnStartupDelays.s10}</option>
                      <option value={15}>{t.settings.general.fetchOnStartupDelays.s15}</option>
                      <option value={30}>{t.settings.general.fetchOnStartupDelays.s30}</option>
                      <option value={60}>{t.settings.general.fetchOnStartupDelays.m1}</option>
                      <option value={120}>{t.settings.general.fetchOnStartupDelays.m2}</option>
                      <option value={300}>{t.settings.general.fetchOnStartupDelays.m5}</option>
                    </select>
                  </div>

                  <label
                    className="toggle"
                    style={{
                      margin: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 10,
                      cursor: 'pointer',
                      userSelect: 'none'
                    }}
                  >
                    <Toggle
                      checked={Boolean(local.pollOnlyWhenUnfocused)}
                      onChange={(next) => update({ pollOnlyWhenUnfocused: next })}
                      label={t.settings.general.pollOnlyWhenUnfocused}
                    />
                    <span style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.3 }}>
                      {t.settings.general.pollOnlyWhenUnfocused}
                    </span>
                  </label>
                  <p className="settings-card-hint" style={{ margin: '6px 0 0 46px' }}>
                    {t.settings.general.pollOnlyWhenUnfocusedHint}
                  </p>
                </div>
              </div>

              <div className="settings-card">
                <CardTitle icon={Search} accent={TAB_META.general.accent}>
                  {t.settings.general.searchTitle}
                </CardTitle>
                <label
                  className="toggle"
                  style={{
                    margin: 0,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 10,
                    cursor: 'pointer',
                    userSelect: 'none'
                  }}
                >
                  <Toggle
                    checked={local.instantSearch !== false}
                    onChange={(next) => update({ instantSearch: next })}
                    label={t.settings.general.instantSearch}
                  />
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.3 }}>
                    {t.settings.general.instantSearch}
                  </span>
                </label>
                <p className="settings-card-hint" style={{ margin: '6px 0 0 46px' }}>
                  {t.settings.general.instantSearchHint}
                </p>
              </div>

              <div className="settings-card">
                <CardTitle icon={BookOpen} accent={TAB_META.general.accent}>
                  {t.settings.general.readingTitle}
                </CardTitle>
                <label
                  className="toggle"
                  style={{
                    margin: 0,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 10,
                    cursor: 'pointer',
                    userSelect: 'none'
                  }}
                >
                  <Toggle
                    checked={local.selectionToolbarEnabled !== false}
                    onChange={(next) => update({ selectionToolbarEnabled: next })}
                    label={t.settings.general.selectionToolbar}
                  />
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.3 }}>
                    {t.settings.general.selectionToolbar}
                  </span>
                </label>
                <p className="settings-card-hint" style={{ margin: '6px 0 0 46px' }}>
                  {t.settings.general.selectionToolbarHint}
                </p>

                <label
                  className="toggle"
                  style={{
                    margin: '14px 0 0',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 10,
                    cursor: 'pointer',
                    userSelect: 'none'
                  }}
                >
                  <Toggle
                    checked={Boolean(local.autoPlayYouTube)}
                    onChange={(next) => update({ autoPlayYouTube: next })}
                    label={t.settings.general.autoPlayYouTube}
                  />
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.3 }}>
                    {t.settings.general.autoPlayYouTube}
                  </span>
                </label>
                <p className="settings-card-hint" style={{ margin: '6px 0 0 46px' }}>
                  {t.settings.general.autoPlayYouTubeHint}
                </p>
              </div>

              <div className="settings-card">
                <CardTitle icon={ExternalLink} accent={TAB_META.general.accent}>
                  {t.settings.general.linksOpenIn}
                </CardTitle>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <select
                    className="form-select"
                    aria-label={t.settings.general.linksOpenIn}
                    value={
                      !local.customBrowserPath
                        ? 'default'
                        : detectedBrowsers.some(
                              (b) => b.path.toLowerCase() === local.customBrowserPath.toLowerCase()
                            )
                          ? local.customBrowserPath
                          : 'custom'
                    }
                    onChange={async (e) => {
                      const val = e.target.value
                      if (val === 'default') {
                        update({ customBrowserPath: '' })
                        return
                      }
                      if (val === 'custom') {
                        const path = await window.api.pickBrowser()
                        if (path) update({ customBrowserPath: path })
                        return
                      }
                      update({ customBrowserPath: val })
                    }}
                    style={{ flex: 1 }}
                  >
                    <option value="default">{t.settings.general.openOptions.default}</option>
                    {detectedBrowsers.length > 0 && (
                      <optgroup label={t.settings.general.openOptions.detectedGroup}>
                        {detectedBrowsers.map((b) => (
                          <option key={b.path} value={b.path}>
                            {b.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <option value="custom">{t.settings.general.openOptions.other}</option>
                  </select>
                  <Tooltip label={t.settings.general.pickTooltip} placement="bottom">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={async () => {
                        const path = await window.api.pickBrowser()
                        if (path) update({ customBrowserPath: path })
                      }}
                      style={{
                        fontSize: 12,
                        padding: '4px 10px',
                        color: 'var(--accent)',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-2)',
                        cursor: 'pointer'
                      }}
                    >
                      {t.settings.general.pickBtn}
                    </button>
                  </Tooltip>
                </div>
                {local.customBrowserPath && (
                  <div
                    style={{
                      fontSize: 11,
                      color: 'var(--text-muted)',
                      marginTop: 8,
                      wordBreak: 'break-all'
                    }}
                  >
                    {local.customBrowserPath}
                  </div>
                )}
              </div>

              <div className="settings-card">
                <CardTitle icon={Layers} accent={TAB_META.general.accent}>
                  {t.settings.general.articleTabsTitle}
                </CardTitle>
                <label className="toggle" style={{ marginBottom: 14 }}>
                  <Toggle
                    checked={local.openArticlesInTabs !== false}
                    onChange={(next) => {
                      update({ openArticlesInTabs: next })
                      if (!next) {
                        useTabsStore.getState().closeAllTabs()
                      }
                    }}
                    label={t.settings.general.openArticlesInTabs}
                  />
                  <span style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                    {t.settings.general.openArticlesInTabs}
                  </span>
                </label>

                <div
                  style={{
                    opacity: local.openArticlesInTabs !== false ? 1 : 0.45,
                    pointerEvents: local.openArticlesInTabs !== false ? 'auto' : 'none',
                    transition: 'opacity 0.2s ease'
                  }}
                >
                  <div style={{ fontSize: 13, color: 'var(--text-primary)', marginBottom: 4 }}>
                    {t.settings.general.articleTabsSession}
                  </div>
                  <div
                    className="form-hint"
                    style={{ marginTop: 0, marginBottom: 10, fontSize: 12, lineHeight: 1.45 }}
                  >
                    {t.settings.general.articleTabsSessionHint}
                  </div>
                  <select
                    className="form-select"
                    aria-label={t.settings.general.articleTabsSession}
                    disabled={local.openArticlesInTabs === false}
                    value={local.articleTabsSession || 'restore'}
                    onChange={(e) =>
                      update({ articleTabsSession: e.target.value as 'restore' | 'clean' })
                    }
                    style={{ width: '100%', fontSize: 12 }}
                  >
                    <option value="restore">{t.settings.general.articleTabsSessionRestore}</option>
                    <option value="clean">{t.settings.general.articleTabsSessionClean}</option>
                  </select>
                </div>
              </div>

              <div className="settings-card">
                <CardTitle icon={Power} accent={TAB_META.general.accent}>
                  {t.settings.general.systemTitle}
                </CardTitle>
                <label className="toggle">
                  <Toggle
                    checked={Boolean(local.autoStart)}
                    onChange={(next) => update({ autoStart: next })}
                    label={t.settings.general.startWithWindows}
                  />
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    {t.settings.general.startWithWindows}
                  </span>
                </label>
                <label className={`toggle ${!local.autoStart ? 'disabled' : ''}`}>
                  <Toggle
                    checked={Boolean(local.startMinimized && local.autoStart)}
                    onChange={(next) => update({ startMinimized: next })}
                    label={t.settings.general.startMinimized}
                    disabled={!local.autoStart}
                  />
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    {t.settings.general.startMinimized}
                    {!local.autoStart && (
                      <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 6 }}>
                        {t.settings.general.requiresStartWithWindows}
                      </span>
                    )}
                  </span>
                </label>
                <label className="toggle" style={{ marginBottom: 0 }}>
                  <Toggle
                    checked={Boolean(local.minimizeToTray)}
                    onChange={(next) =>
                      update({ minimizeToTray: next, closeChoiceRemembered: true })
                    }
                    label={t.settings.general.minimizeToTray}
                  />
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    {t.settings.general.minimizeToTray}
                  </span>
                  {local.closeChoiceRemembered && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ marginLeft: 'auto', fontSize: 11, padding: '3px 8px' }}
                      onClick={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        update({ closeChoiceRemembered: false })
                      }}
                    >
                      {t.settings.general.resetCloseChoice}
                    </button>
                  )}
                </label>
                <div className="toggle" style={{ marginTop: 12, marginBottom: 0 }}>
                  <Toggle
                    checked={Boolean(local.autoUpdate)}
                    onChange={(next) => update({ autoUpdate: next })}
                    label={t.about.autoUpdates}
                    describedBy="settings-update-notifications-desc"
                  />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>
                      {t.about.autoUpdates}
                    </div>
                    <div
                      id="settings-update-notifications-desc"
                      style={{ fontSize: 11, color: 'var(--text-secondary)' }}
                    >
                      {t.about.autoUpdatesHint}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === 'appearance' && (
            <>
              <div className="settings-card">
                <CardTitle icon={Palette} accent={TAB_META.appearance.accent}>
                  {t.settings.general.theme}
                </CardTitle>
                <div
                  className="theme-picker"
                  role="radiogroup"
                  aria-label={t.settings.general.theme}
                >
                  {themes.map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      role="radio"
                      aria-checked={local.theme === theme.id}
                      className={`theme-option${local.theme === theme.id ? ' is-active' : ''}`}
                      onClick={() => {
                        document.documentElement.setAttribute('data-theme', theme.id)
                        // The tint has one value per face, so switching the theme
                        // repaints the accent as well.
                        applyTint(document.documentElement, local.tint, theme.id)
                        try {
                          localStorage.setItem('cyberfeeds-theme', theme.id)
                        } catch {
                          /* ignore */
                        }
                        update({ theme: theme.id })
                      }}
                    >
                      <span className={`theme-swatch theme-swatch--${theme.id}`} aria-hidden="true">
                        <span className="theme-swatch-accent" />
                      </span>
                      <span className="theme-option-label">{theme.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="settings-card">
                <CardTitle icon={Palette} accent={TAB_META.appearance.accent}>
                  {t.settings.general.tint}
                </CardTitle>
                <div className="tint-picker" role="radiogroup" aria-label={t.settings.general.tint}>
                  {TINTS.map((tint) => (
                    <button
                      key={tint.id}
                      type="button"
                      role="radio"
                      aria-checked={local.tint === tint.id}
                      aria-label={t.settings.general.tints[tint.id]}
                      className={`tint-option${local.tint === tint.id ? ' is-active' : ''}`}
                      data-tint={tint.id}
                      disabled={local.theme === 'grayscale'}
                      onClick={() => {
                        applyTint(document.documentElement, tint.id, local.theme)
                        update({ tint: tint.id as TintId })
                      }}
                    >
                      <span
                        className="tint-swatch"
                        style={
                          {
                            '--tint-swatch-dark': tint.dark,
                            '--tint-swatch-light': tint.light
                          } as React.CSSProperties
                        }
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
                <p className="settings-card-hint tint-hint">{t.settings.general.tintHint}</p>
              </div>

              <div className="settings-card">
                <CardTitle icon={LayoutDashboard} accent={TAB_META.appearance.accent}>
                  {t.settings.general.layout}
                </CardTitle>
                <select
                  className="form-select"
                  aria-label={t.settings.general.layout}
                  value={local.layout}
                  onChange={(e) => update({ layout: e.target.value as AppSettings['layout'] })}
                >
                  <option value="three-panel">{t.settings.general.layouts.threePanel}</option>
                  <option value="two-panel">{t.settings.general.layouts.twoPanel}</option>
                  <option value="one-panel">{t.settings.general.layouts.onePanel}</option>
                  <option value="horizontal-split">
                    {t.settings.general.layouts.horizontalSplit}
                  </option>
                </select>
                <label className="toggle" style={{ marginTop: 12, marginBottom: 0 }}>
                  <Toggle
                    checked={Boolean(local.showArticleThumbnails)}
                    onChange={(next) => update({ showArticleThumbnails: next })}
                    label={t.settings.general.showThumbnails}
                  />
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    {t.settings.general.showThumbnails}
                  </span>
                </label>
              </div>

              <div className="settings-card">
                <CardTitle icon={Monitor} accent={TAB_META.appearance.accent}>
                  {t.settings.fontSizes.interfaceScaleTitle}
                </CardTitle>
                <div className="form-group" style={{ marginBottom: 8 }}>
                  <label className="form-label" htmlFor="settings-interface-scale">
                    {t.settings.fontSizes.interfaceScale.replace(
                      '{size}',
                      String(normalizeInterfaceScale(local.interfaceScale))
                    )}
                  </label>
                  <input
                    id="settings-interface-scale"
                    type="range"
                    min={INTERFACE_SCALE_MIN}
                    max={INTERFACE_SCALE_MAX}
                    step={INTERFACE_SCALE_STEP}
                    value={normalizeInterfaceScale(local.interfaceScale)}
                    onPointerDown={(e) => startPeeking(e.currentTarget)}
                    onMouseDown={(e) => startPeeking(e.currentTarget)}
                    onTouchStart={(e) => startPeeking(e.currentTarget)}
                    onInput={(e) => startPeeking(e.currentTarget)}
                    onKeyDown={(e) => {
                      if (
                        [
                          'ArrowLeft',
                          'ArrowRight',
                          'ArrowUp',
                          'ArrowDown',
                          'PageUp',
                          'PageDown',
                          'Home',
                          'End'
                        ].includes(e.key)
                      ) {
                        startPeeking(e.currentTarget)
                      }
                    }}
                    onBlur={(e) => {
                      const overlay = e.currentTarget.closest('.panel-overlay')
                      if (overlay) {
                        if (peekTimer.current) clearTimeout(peekTimer.current)
                        overlay.classList.remove('is-peeking')
                      }
                    }}
                    onChange={(e) => {
                      const scale = normalizeInterfaceScale(e.target.value)
                      window.api.setZoomFactor(interfaceScaleToZoomFactor(scale))
                      update({ interfaceScale: scale }, 400)
                    }}
                    style={{ width: '100%' }}
                  />
                </div>
                <p className="settings-card-hint" style={{ marginBottom: 0 }}>
                  {t.settings.fontSizes.interfaceScaleHint}
                </p>
              </div>

              <div className="settings-card">
                <CardTitle icon={Type} accent={TAB_META.appearance.accent}>
                  {t.settings.fontSizes.title}
                </CardTitle>
                <p className="settings-card-hint">{t.settings.fontSizes.explanation}</p>
                <div className="form-group">
                  <label className="form-label" htmlFor="settings-sidebar-font-size">
                    {t.settings.fontSizes.sidebar.replace(
                      '{size}',
                      String(local.sidebarFontSize ?? 13)
                    )}
                  </label>
                  <input
                    id="settings-sidebar-font-size"
                    type="range"
                    min={10}
                    max={16}
                    step={1}
                    value={local.sidebarFontSize ?? 13}
                    onPointerDown={(e) => startPeeking(e.currentTarget)}
                    onMouseDown={(e) => startPeeking(e.currentTarget)}
                    onTouchStart={(e) => startPeeking(e.currentTarget)}
                    onInput={(e) => startPeeking(e.currentTarget)}
                    onKeyDown={(e) => {
                      if (
                        [
                          'ArrowLeft',
                          'ArrowRight',
                          'ArrowUp',
                          'ArrowDown',
                          'PageUp',
                          'PageDown',
                          'Home',
                          'End'
                        ].includes(e.key)
                      ) {
                        startPeeking(e.currentTarget)
                      }
                    }}
                    onBlur={(e) => {
                      const overlay = e.currentTarget.closest('.panel-overlay')
                      if (overlay) {
                        if (peekTimer.current) clearTimeout(peekTimer.current)
                        overlay.classList.remove('is-peeking')
                      }
                    }}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      document.documentElement.style.setProperty('--sidebar-font-size', `${v}px`)
                      update({ sidebarFontSize: v }, 400)
                    }}
                    style={{ width: '100%' }}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="settings-list-font-size">
                    {t.settings.fontSizes.articleList.replace(
                      '{size}',
                      String(local.listFontSize ?? 13)
                    )}
                  </label>
                  <input
                    id="settings-list-font-size"
                    type="range"
                    min={10}
                    max={16}
                    step={1}
                    value={local.listFontSize ?? 13}
                    onPointerDown={(e) => startPeeking(e.currentTarget)}
                    onMouseDown={(e) => startPeeking(e.currentTarget)}
                    onTouchStart={(e) => startPeeking(e.currentTarget)}
                    onInput={(e) => startPeeking(e.currentTarget)}
                    onKeyDown={(e) => {
                      if (
                        [
                          'ArrowLeft',
                          'ArrowRight',
                          'ArrowUp',
                          'ArrowDown',
                          'PageUp',
                          'PageDown',
                          'Home',
                          'End'
                        ].includes(e.key)
                      ) {
                        startPeeking(e.currentTarget)
                      }
                    }}
                    onBlur={(e) => {
                      const overlay = e.currentTarget.closest('.panel-overlay')
                      if (overlay) {
                        if (peekTimer.current) clearTimeout(peekTimer.current)
                        overlay.classList.remove('is-peeking')
                      }
                    }}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      document.documentElement.style.setProperty('--list-font-size', `${v}px`)
                      update({ listFontSize: v }, 400)
                    }}
                    style={{ width: '100%' }}
                  />
                </div>
                <div className="form-group" style={{ marginTop: 14, marginBottom: 0 }}>
                  <label className="form-label" htmlFor="settings-reader-font-size">
                    {t.settings.fontSizes.reader.replace(
                      '{size}',
                      String(local.readingFontSize ?? 16)
                    )}
                  </label>
                  <input
                    id="settings-reader-font-size"
                    type="range"
                    min={12}
                    max={24}
                    step={1}
                    value={local.readingFontSize ?? 16}
                    onChange={(e) => {
                      const size = Number(e.target.value)
                      useSettingsStore.setState((state) => ({
                        settings: { ...state.settings, readingFontSize: size }
                      }))
                      update({ readingFontSize: size }, 400)
                    }}
                    style={{ width: '100%' }}
                  />
                  <p
                    className="reader-font-preview"
                    style={{
                      fontSize: `${local.readingFontSize ?? 16}px`,
                      lineHeight: local.readingLineHeight ?? 1.7
                    }}
                  >
                    {t.settings.fontSizes.readerPreview}
                  </p>
                </div>
              </div>

              <div className="settings-card">
                <CardTitle icon={Sparkles} accent={TAB_META.appearance.accent}>
                  {t.settings.general.suitePromoTitle}
                </CardTitle>
                <label
                  className="toggle"
                  style={{
                    margin: 0,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 10,
                    cursor: 'pointer',
                    userSelect: 'none'
                  }}
                >
                  <Toggle
                    checked={local.showSuitePromo !== false}
                    onChange={(next) => update({ showSuitePromo: next })}
                    label={t.settings.general.showSuitePromo}
                  />
                  <div>
                    <span style={{ fontSize: 13, color: 'var(--text-primary)', display: 'block' }}>
                      {t.settings.general.showSuitePromo}
                    </span>
                    <span className="form-hint" style={{ marginTop: 2, display: 'block' }}>
                      {t.settings.general.showSuitePromoHint}
                    </span>
                  </div>
                </label>
              </div>
            </>
          )}

          {activeTab === 'filters' && (
            <>
              {/* Priority Topics Card */}
              <div className="settings-card">
                <CardTitle icon={Star} accent={TAB_META.filters.accent}>
                  {t.settings.filters.priorityTitle}
                </CardTitle>
                <p className="settings-card-hint" style={{ margin: '0 0 14px' }}>
                  {t.settings.filters.priorityDesc}
                </p>

                <form
                  onSubmit={handleAddPriorityKeyword}
                  style={{ display: 'flex', gap: 8, marginBottom: 14 }}
                >
                  <input
                    type="text"
                    className="form-input"
                    style={{ flex: 1 }}
                    placeholder={t.settings.filters.priorityPlaceholder}
                    value={newPriorityInput}
                    aria-label={t.settings.filters.priorityPlaceholder}
                    aria-invalid={priorityKeywordError || undefined}
                    aria-describedby={
                      priorityKeywordError ? 'settings-priority-keyword-error' : undefined
                    }
                    onChange={(e) => {
                      setNewPriorityInput(e.target.value)
                      setPriorityKeywordError(false)
                    }}
                  />
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={!newPriorityInput.trim()}
                    style={{ padding: '0 14px' }}
                  >
                    <Plus size={14} />
                    <span>{t.settings.filters.addKeyword}</span>
                  </button>
                </form>
                {priorityKeywordError && (
                  <p
                    id="settings-priority-keyword-error"
                    className="settings-field-error"
                    role="alert"
                    style={{ margin: '-6px 0 12px' }}
                  >
                    {t.settings.filters.duplicateKeyword}
                  </p>
                )}

                <div className="settings-keyword-chips-container">
                  {(local.filters?.priorityKeywords ?? []).length === 0 ? (
                    <span style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic' }}>
                      {t.settings.filters.noKeywords}
                    </span>
                  ) : (
                    (local.filters?.priorityKeywords ?? []).map((kw) => (
                      <span key={kw} className="settings-keyword-chip priority">
                        <Star size={11} fill="var(--star)" color="var(--star)" />
                        <span>{kw}</span>
                        <button
                          type="button"
                          className="settings-keyword-delete"
                          onClick={() => handleRemovePriorityKeyword(kw)}
                          aria-label={t.settings.filters.removeKeyword.replace('{keyword}', kw)}
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>

              {/* Noise & Mute Rules Card */}
              <div className="settings-card">
                <CardTitle icon={Ban} accent={TAB_META.filters.accent}>
                  {t.settings.filters.muteTitle}
                </CardTitle>
                <p className="settings-card-hint" style={{ margin: '0 0 14px' }}>
                  {t.settings.filters.muteDesc}
                </p>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    marginBottom: 14,
                    paddingBottom: 14,
                    borderBottom: '1px solid var(--border-muted)'
                  }}
                >
                  <label
                    className="form-label"
                    htmlFor="settings-mute-action"
                    style={{ margin: 0, fontSize: 13 }}
                  >
                    {t.settings.filters.muteAction}
                  </label>
                  <select
                    id="settings-mute-action"
                    className="form-select"
                    style={{ width: 'auto', minWidth: 200 }}
                    value={local.filters?.muteAction ?? 'hide'}
                    onChange={(e) => handleMuteActionChange(e.target.value as 'hide' | 'autoRead')}
                  >
                    <option value="hide">{t.settings.filters.muteActionHide}</option>
                    <option value="autoRead">{t.settings.filters.muteActionAutoRead}</option>
                  </select>
                </div>

                <form
                  onSubmit={handleAddMuteKeyword}
                  style={{ display: 'flex', gap: 8, marginBottom: 14 }}
                >
                  <input
                    type="text"
                    className="form-input"
                    style={{ flex: 1 }}
                    placeholder={t.settings.filters.mutePlaceholder}
                    value={newMuteInput}
                    aria-label={t.settings.filters.mutePlaceholder}
                    aria-invalid={muteKeywordError || undefined}
                    aria-describedby={muteKeywordError ? 'settings-mute-keyword-error' : undefined}
                    onChange={(e) => {
                      setNewMuteInput(e.target.value)
                      setMuteKeywordError(false)
                    }}
                  />
                  <button
                    type="submit"
                    className="btn btn-secondary"
                    disabled={!newMuteInput.trim()}
                    style={{ padding: '0 14px' }}
                  >
                    <Plus size={14} />
                    <span>{t.settings.filters.addKeyword}</span>
                  </button>
                </form>
                {muteKeywordError && (
                  <p
                    id="settings-mute-keyword-error"
                    className="settings-field-error"
                    role="alert"
                    style={{ margin: '-6px 0 12px' }}
                  >
                    {t.settings.filters.duplicateKeyword}
                  </p>
                )}

                <div className="settings-keyword-chips-container">
                  {(local.filters?.muteKeywords ?? []).length === 0 ? (
                    <span style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic' }}>
                      {t.settings.filters.noKeywords}
                    </span>
                  ) : (
                    (local.filters?.muteKeywords ?? []).map((kw) => (
                      <span key={kw} className="settings-keyword-chip mute">
                        <span>{kw}</span>
                        <button
                          type="button"
                          className="settings-keyword-delete"
                          onClick={() => handleRemoveMuteKeyword(kw)}
                          aria-label={t.settings.filters.removeKeyword.replace('{keyword}', kw)}
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>
            </>
          )}

          {activeTab === 'notifications' && (
            <>
              {/* Card 1: General Notifications */}
              <div className="settings-card">
                <CardTitle icon={Bell} accent={TAB_META.notifications.accent}>
                  {t.settings.notifications.title}
                </CardTitle>
                <label className="toggle" style={{ marginBottom: 14 }}>
                  <Toggle
                    checked={Boolean(local.notifications.enabled)}
                    onChange={(next) => updateNotif({ enabled: next })}
                    label={t.settings.notifications.enable}
                  />
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    {t.settings.notifications.enable}
                  </span>
                </label>

                <label className="toggle" style={{ marginBottom: 14 }}>
                  <Toggle
                    checked={Boolean(local.notifications.showThumbnails)}
                    onChange={(next) => updateNotif({ showThumbnails: next })}
                    label={t.settings.notifications.showThumbnails}
                  />
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    {t.settings.notifications.showThumbnails}
                  </span>
                </label>

                <div className="form-group">
                  <label className="form-label" htmlFor="settings-notification-display-mode">
                    {t.settings.notifications.displayMode}
                  </label>
                  <select
                    id="settings-notification-display-mode"
                    className="form-select"
                    value={local.notifications.displayMode || 'automatic'}
                    onChange={(e) =>
                      updateNotif({
                        displayMode: e.target.value as AppSettings['notifications']['displayMode']
                      })
                    }
                  >
                    <option value="automatic">
                      {t.settings.notifications.displayModes.automatic}
                    </option>
                    <option value="detailed">
                      {t.settings.notifications.displayModes.detailed}
                    </option>
                    <option value="compact">{t.settings.notifications.displayModes.compact}</option>
                  </select>
                  <p className="settings-card-hint" style={{ margin: '8px 0 0' }}>
                    {t.settings.notifications.displayModeHints?.[
                      local.notifications.displayMode || 'automatic'
                    ] || t.settings.notifications.displayModeHint}
                  </p>
                </div>

                <label className="toggle" style={{ marginBottom: 14 }}>
                  <Toggle
                    checked={Boolean(local.notifications.disableOnFullscreen)}
                    onChange={(next) => updateNotif({ disableOnFullscreen: next })}
                    label={t.settings.notifications.disableOnFullscreen}
                  />
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    {t.settings.notifications.disableOnFullscreen}
                  </span>
                </label>

                <div style={{ marginBottom: 14 }}>
                  <label className="toggle" style={{ marginBottom: 6 }}>
                    <Toggle
                      checked={Boolean(local.notifications.closeOnViewInApp)}
                      onChange={(next) => updateNotif({ closeOnViewInApp: next })}
                      label={t.settings.notifications.closeOnViewInApp}
                    />
                    <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                      {t.settings.notifications.closeOnViewInApp}
                    </span>
                  </label>
                  <p className="settings-card-hint" style={{ margin: '0 0 0 46px' }}>
                    {t.settings.notifications.closeOnViewInAppHint}
                  </p>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">{t.settings.notifications.openBehavior}</label>
                  <div className="open-behavior-picker">
                    <button
                      type="button"
                      className={`open-behavior-option${(local.notifications.openBehavior || 'app') === 'app' ? ' is-active' : ''}`}
                      aria-pressed={(local.notifications.openBehavior || 'app') === 'app'}
                      onClick={() => updateNotif({ openBehavior: 'app' })}
                    >
                      {t.settings.notifications.openInApp}
                    </button>
                    <button
                      type="button"
                      className={`open-behavior-option${local.notifications.openBehavior === 'browser' ? ' is-active' : ''}`}
                      aria-pressed={local.notifications.openBehavior === 'browser'}
                      onClick={() => updateNotif({ openBehavior: 'browser' })}
                    >
                      {t.settings.notifications.openInBrowser}
                    </button>
                  </div>
                  <p className="settings-card-hint" style={{ margin: '8px 0 0' }}>
                    {t.settings.notifications.openBehaviorHint}
                  </p>
                </div>
              </div>

              {/* Card 2: Display & Position */}
              <div className="settings-card">
                <CardTitle icon={Monitor} accent={TAB_META.notifications.accent}>
                  {t.settings.notifications.displayAndPositionTitle}
                </CardTitle>
                <div className="form-group">
                  <label className="form-label" htmlFor="settings-notification-monitor">
                    {t.settings.notifications.displayMonitor}
                  </label>
                  <select
                    id="settings-notification-monitor"
                    className="form-select"
                    value={local.notifications.displayId}
                    onChange={(e) => {
                      const selectedId = Number(e.target.value)
                      const selectedDisplay = displays.find((d) => d.id === selectedId)
                      updateNotif({
                        displayId: selectedId,
                        displayBounds: selectedDisplay?.bounds
                      })
                    }}
                  >
                    <option value={-1}>{t.settings.notifications.activeDisplay}</option>
                    {displays.map((d) => (
                      <option key={d.id} value={d.id}>
                        {displayName(d, t.settings.notifications)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">{t.settings.notifications.position}</label>
                  <div className="notif-placement-row">
                    <div
                      className="position-monitor"
                      role="group"
                      aria-label={t.settings.notifications.position}
                    >
                      {positionCells.map((cell, idx) => {
                        if (!cell.id) {
                          return (
                            <div key={idx} className="position-cell is-spacer">
                              {cell.dot === 'center' && <span className="position-center-mark" />}
                            </div>
                          )
                        }
                        const isActive = local.notifications.position === cell.id
                        return (
                          <Tooltip
                            key={cell.id}
                            label={t.settings.notifications.positions[cell.id]}
                            placement="top"
                          >
                            <button
                              type="button"
                              className={`position-cell${isActive ? ' is-active' : ''}`}
                              onClick={() => {
                                updateNotif({ position: cell.id! })
                                previewNow(false)
                              }}
                              aria-label={t.settings.notifications.positions[cell.id]}
                              aria-pressed={isActive}
                            >
                              <span className={`position-dot ${cell.dot}`} />
                            </button>
                          </Tooltip>
                        )
                      })}
                    </div>
                    <button
                      type="button"
                      className={`btn settings-preview-btn${testing ? ' is-sending' : ''}`}
                      disabled={testing}
                      onClick={async () => {
                        setTesting(true)
                        try {
                          await window.api.previewNotification(local.notifications, true)
                        } finally {
                          setTimeout(() => setTesting(false), 700)
                        }
                      }}
                    >
                      {testing ? <Zap size={15} /> : <Bell size={15} />}
                      {testing
                        ? t.settings.notifications.sendingBtn
                        : t.settings.notifications.previewBtn}
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    borderTop: '1px solid var(--border-muted)',
                    paddingTop: 14,
                    marginTop: 14
                  }}
                >
                  <div className="form-group">
                    <label className="form-label" htmlFor="settings-notification-popup-scale">
                      {t.settings.notifications.popupScale.replace(
                        '{size}',
                        String(normalizeNotificationScale(local.notifications.popupScale))
                      )}
                    </label>
                    <input
                      id="settings-notification-popup-scale"
                      type="range"
                      min={NOTIFICATION_SCALE_MIN}
                      max={NOTIFICATION_SCALE_MAX}
                      step={NOTIFICATION_SCALE_STEP}
                      value={normalizeNotificationScale(local.notifications.popupScale)}
                      onChange={(e) => {
                        notifSizeDirtyRef.current = true
                        updateNotif({ popupScale: normalizeNotificationScale(e.target.value) }, 300)
                      }}
                      onPointerUp={flushNotifSizePreview}
                      onKeyUp={flushNotifSizePreview}
                      style={{ width: '100%' }}
                    />
                    <p className="settings-card-hint" style={{ margin: '6px 0 0' }}>
                      {t.settings.notifications.popupScaleHint}
                    </p>
                  </div>

                  <div
                    className="form-group"
                    style={{
                      marginBottom:
                        normalizeNotificationScale(local.notifications.popupScale) !==
                          DEFAULT_NOTIFICATION_SCALE ||
                        normalizeNotificationWidth(local.notifications.popupWidth) !==
                          DEFAULT_NOTIFICATION_WIDTH
                          ? 10
                          : 0
                    }}
                  >
                    <label className="form-label" htmlFor="settings-notification-popup-width">
                      {t.settings.notifications.popupWidth.replace(
                        '{width}',
                        String(normalizeNotificationWidth(local.notifications.popupWidth))
                      )}
                    </label>
                    <input
                      id="settings-notification-popup-width"
                      type="range"
                      min={NOTIFICATION_WIDTH_MIN}
                      max={NOTIFICATION_WIDTH_MAX}
                      step={NOTIFICATION_WIDTH_STEP}
                      value={normalizeNotificationWidth(local.notifications.popupWidth)}
                      onChange={(e) => {
                        notifSizeDirtyRef.current = true
                        updateNotif({ popupWidth: normalizeNotificationWidth(e.target.value) }, 300)
                      }}
                      onPointerUp={flushNotifSizePreview}
                      onKeyUp={flushNotifSizePreview}
                      style={{ width: '100%' }}
                    />
                    <p className="settings-card-hint" style={{ margin: '6px 0 0' }}>
                      {t.settings.notifications.popupWidthHint}
                    </p>
                  </div>

                  {(normalizeNotificationScale(local.notifications.popupScale) !==
                    DEFAULT_NOTIFICATION_SCALE ||
                    normalizeNotificationWidth(local.notifications.popupWidth) !==
                      DEFAULT_NOTIFICATION_WIDTH) && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ fontSize: 12, padding: '4px 10px' }}
                      onClick={() => {
                        notifSizeDirtyRef.current = false
                        updateNotif({
                          popupScale: DEFAULT_NOTIFICATION_SCALE,
                          popupWidth: DEFAULT_NOTIFICATION_WIDTH
                        })
                        previewNow(false)
                      }}
                    >
                      <RotateCcw size={12} />
                      {t.settings.notifications.resetSize}
                    </button>
                  )}
                </div>
              </div>

              {/* Card 3: Timing & Stacking */}
              <div className="settings-card">
                <CardTitle icon={Clock} accent={TAB_META.notifications.accent}>
                  {t.settings.notifications.timingTitle}
                </CardTitle>
                <div className="form-group">
                  <label className="form-label" htmlFor="settings-notification-duration">
                    {t.settings.notifications.duration}
                  </label>
                  <input
                    id="settings-notification-duration"
                    className="form-input"
                    type="number"
                    min={1}
                    max={60}
                    step={0.5}
                    aria-invalid={numericErrors.duration || undefined}
                    aria-describedby={
                      numericErrors.duration ? 'settings-duration-error' : undefined
                    }
                    value={
                      local.notifications.duration
                        ? local.notifications.duration / 1000
                        : DEFAULT_NOTIFICATION_DURATION_MS / 1000
                    }
                    onChange={(e) => {
                      const raw = e.target.value
                      const val = Number(raw)
                      if (raw.trim() === '' || !Number.isFinite(val) || val <= 0 || val > 60) {
                        setNumericError('duration', true)
                        return
                      }
                      setNumericError('duration', false)
                      updateNotif({ duration: Math.round(val * 1000) }, 300)
                    }}
                  />
                  {numericErrors.duration && (
                    <p id="settings-duration-error" className="settings-field-error" role="alert">
                      {t.settings.invalidNumber}
                    </p>
                  )}
                </div>

                <div style={{ marginBottom: 14 }}>
                  <label className="toggle" style={{ marginBottom: 6 }}>
                    <Toggle
                      checked={Boolean(local.notifications.alwaysPauseOnHover)}
                      onChange={(next) => updateNotif({ alwaysPauseOnHover: next })}
                      label={t.settings.notifications.alwaysPauseOnHover}
                    />
                    <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                      {t.settings.notifications.alwaysPauseOnHover}
                    </span>
                  </label>
                  <p className="settings-card-hint" style={{ margin: '0 0 0 46px' }}>
                    {t.settings.notifications.alwaysPauseOnHoverHint}
                  </p>
                </div>

                <div
                  className="form-group"
                  style={{ borderTop: '1px solid var(--border-muted)', paddingTop: 14 }}
                >
                  <label className="form-label" htmlFor="settings-notification-max-stack">
                    {t.settings.notifications.maxStack}
                  </label>
                  <input
                    id="settings-notification-max-stack"
                    className="form-input"
                    type="number"
                    min={1}
                    max={10}
                    step={1}
                    aria-invalid={numericErrors.maxStack || undefined}
                    aria-describedby={
                      numericErrors.maxStack ? 'settings-max-stack-error' : undefined
                    }
                    value={local.notifications.maxStack}
                    onChange={(e) => {
                      const raw = e.target.value
                      const val = Number(raw)
                      if (
                        raw.trim() === '' ||
                        !Number.isFinite(val) ||
                        !Number.isInteger(val) ||
                        val < 1 ||
                        val > 10
                      ) {
                        setNumericError('maxStack', true)
                        return
                      }
                      setNumericError('maxStack', false)
                      updateNotif({ maxStack: val }, 300)
                    }}
                  />
                  {numericErrors.maxStack && (
                    <p id="settings-max-stack-error" className="settings-field-error" role="alert">
                      {t.settings.invalidNumber}
                    </p>
                  )}
                  <p className="settings-card-hint" style={{ margin: '8px 0 0' }}>
                    {t.settings.notifications.maxStackHint}
                  </p>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="settings-notification-max-height">
                    {t.settings.notifications.maxHeight}
                  </label>
                  <input
                    id="settings-notification-max-height"
                    className="form-input"
                    type="number"
                    min={35}
                    max={90}
                    step={5}
                    aria-invalid={numericErrors.maxHeight || undefined}
                    aria-describedby={
                      numericErrors.maxHeight ? 'settings-max-height-error' : undefined
                    }
                    value={
                      local.notifications.maxHeight >= 35 && local.notifications.maxHeight <= 90
                        ? local.notifications.maxHeight
                        : 65
                    }
                    onChange={(e) => {
                      const raw = e.target.value
                      const value = Number(raw)
                      if (
                        raw.trim() === '' ||
                        !Number.isFinite(value) ||
                        value < 35 ||
                        value > 90
                      ) {
                        setNumericError('maxHeight', true)
                        return
                      }
                      setNumericError('maxHeight', false)
                      updateNotif({ maxHeight: value }, 300)
                    }}
                  />
                  {numericErrors.maxHeight && (
                    <p id="settings-max-height-error" className="settings-field-error" role="alert">
                      {t.settings.invalidNumber}
                    </p>
                  )}
                  <p className="settings-card-hint" style={{ margin: '8px 0 0' }}>
                    {t.settings.notifications.maxHeightHint}
                  </p>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="settings-notification-history-limit">
                    {t.settings.notifications.historyLimit}
                  </label>
                  <select
                    id="settings-notification-history-limit"
                    className="form-select"
                    value={local.notifications.historyLimit ?? 1000}
                    onChange={(e) => updateNotif({ historyLimit: Number(e.target.value) })}
                  >
                    <option value={100}>100</option>
                    <option value={200}>200</option>
                    <option value={500}>500</option>
                    <option value={1000}>1000 ({t.settings.notifications.defaultPreset})</option>
                    <option value={2000}>2000</option>
                    <option value={5000}>5000</option>
                    <option value={0}>{t.settings.notifications.unlimited}</option>
                  </select>
                  <p className="settings-card-hint" style={{ margin: '8px 0 0' }}>
                    {t.settings.notifications.historyLimitHint}
                  </p>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="settings-notification-snooze-duration">
                    {t.settings.notifications.snoozeDuration}
                  </label>
                  <select
                    id="settings-notification-snooze-duration"
                    className="form-select"
                    value={local.notifications.snoozeMinutes ?? 30}
                    onChange={(e) => updateNotif({ snoozeMinutes: Number(e.target.value) })}
                  >
                    <option value={15}>15m</option>
                    <option value={30}>30m</option>
                    <option value={60}>1h</option>
                    <option value={120}>2h</option>
                    <option value={240}>4h</option>
                    <option value={480}>8h</option>
                    <option value={1440}>24h</option>
                  </select>
                </div>
              </div>

              {/* Card 4: Sound */}
              <div className="settings-card">
                <CardTitle icon={Volume2} accent={TAB_META.notifications.accent}>
                  {t.settings.notifications.soundTitle}
                </CardTitle>
                <label className="toggle" style={{ marginBottom: 14 }}>
                  <Toggle
                    checked={Boolean(local.notifications.soundEnabled)}
                    onChange={(next) => updateNotif({ soundEnabled: next })}
                    label={t.settings.notifications.soundEnabled}
                  />
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    {t.settings.notifications.soundEnabled}
                  </span>
                </label>

                <div
                  className="form-group"
                  style={{
                    marginBottom: 0,
                    opacity: local.notifications.soundEnabled ? 1 : 0.5,
                    pointerEvents: local.notifications.soundEnabled ? 'auto' : 'none'
                  }}
                >
                  <label className="form-label" htmlFor="settings-alert-sound-browse">
                    {t.settings.notifications.alertSound}
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      type="button"
                      id="settings-alert-sound-browse"
                      className="btn btn-secondary"
                      style={{ fontSize: 12 }}
                      disabled={!local.notifications.soundEnabled}
                      onClick={async () => {
                        const filePath = await window.api.pickSoundFile()
                        if (filePath) updateNotif({ soundFile: filePath })
                      }}
                    >
                      {t.settings.notifications.browseBtn}
                    </button>
                    <span
                      style={{
                        fontSize: 12,
                        color: 'var(--text-secondary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        flex: 1
                      }}
                    >
                      {local.notifications.soundFile
                        ? local.notifications.soundFile.split(/[\\/]/).pop()
                        : t.settings.notifications.systemDefaultSound}
                    </span>
                    {local.notifications.soundFile && (
                      <Tooltip label={t.settings.notifications.resetToDefault} placement="bottom">
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ fontSize: 11, padding: '2px 6px' }}
                          disabled={!local.notifications.soundEnabled}
                          onClick={() => updateNotif({ soundFile: null })}
                        >
                          ✕
                        </button>
                      </Tooltip>
                    )}
                  </div>
                </div>
              </div>

              {/* Card 5: Ignored/Muted Feeds */}
              <div className="settings-card">
                <CardTitle
                  icon={BellOff}
                  accent={TAB_META.notifications.accent}
                  badge={
                    mutedCount > 0 ? (
                      <span
                        className="cyber-badge"
                        style={{
                          marginLeft: 'auto',
                          fontSize: 10,
                          padding: '2px 6px',
                          color: 'var(--amber, #d29922)',
                          borderColor: 'var(--amber, #d29922)',
                          background: 'rgba(210, 153, 34, 0.12)',
                          textTransform: 'none',
                          letterSpacing: 'normal',
                          fontWeight: 600
                        }}
                      >
                        {plural(
                          pluralFamily(t.settings.notifications, 'mutedCount'),
                          mutedCount,
                          language
                        )}
                      </span>
                    ) : undefined
                  }
                >
                  {t.settings.notifications.ignoredFeeds}
                </CardTitle>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                  {t.settings.notifications.ignoredFeedsHint}
                </div>
                {feeds.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {t.settings.notifications.ignoredFeedsEmpty}
                  </div>
                ) : (
                  <div className="muted-feeds-list">
                    {ignoredFeedGroups.map((group) => (
                      <div key={group.id || 'unfiled'}>
                        <div className="muted-feeds-group">{group.name}</div>
                        {group.feeds.map((feed) => {
                          const muted = (local.notifications.feedFilters ?? []).includes(feed.id)
                          return (
                            <label key={feed.id} className="muted-feeds-row">
                              <input
                                type="checkbox"
                                checked={muted}
                                onChange={() => toggleIgnoredFeed(feed.id)}
                              />
                              <FeedFavicon icon={feed.icon} title={feed.title} size={14} />
                              <span className="muted-feeds-title">{feed.title}</span>
                            </label>
                          )
                        })}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'keyboard' && (
            <div className="settings-card">
              {Object.entries(local.shortcuts).map(([key, shortcut]) => (
                <div key={key} className="shortcut-row">
                  <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>
                    {t.settings.keyboard.actions[key as keyof typeof t.settings.keyboard.actions]}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <HotkeyRecorder
                      actionKey={key}
                      label={
                        t.settings.keyboard.actions[key as keyof typeof t.settings.keyboard.actions]
                      }
                      value={shortcut.accelerator}
                      onChange={(newVal) => {
                        const cur = localRef.current.shortcuts
                        const newShortcuts = { ...cur }
                        newShortcuts[key as keyof KeyboardShortcuts] = {
                          ...cur[key as keyof KeyboardShortcuts],
                          accelerator: newVal,
                          enabled: newVal !== ''
                        }
                        updateShortcuts(newShortcuts)
                      }}
                      shortcuts={local.shortcuts}
                      t={t}
                    />
                    {shortcut.accelerator ? (
                      <Tooltip label={t.settings.keyboard.clear} placement="bottom">
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{
                            fontSize: 12,
                            width: 26,
                            height: 26,
                            padding: 0,
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border)',
                            background: 'var(--bg-2)',
                            cursor: 'pointer',
                            color: 'var(--orange)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                          }}
                          onClick={() => {
                            const cur = localRef.current.shortcuts
                            const newShortcuts = { ...cur }
                            newShortcuts[key as keyof KeyboardShortcuts] = {
                              ...cur[key as keyof KeyboardShortcuts],
                              accelerator: '',
                              enabled: false
                            }
                            updateShortcuts(newShortcuts)
                          }}
                        >
                          <X size={12} />
                        </button>
                      </Tooltip>
                    ) : null}
                  </div>
                  {key === 'showHide' ? (
                    <span
                      style={{
                        fontSize: 11,
                        color: 'var(--text-secondary)',
                        display: 'inline-block',
                        width: 42,
                        textAlign: 'left'
                      }}
                    >
                      {t.settings.keyboard.scopeGlobal}
                    </span>
                  ) : (
                    <Tooltip
                      label={
                        !shortcut.accelerator.trim()
                          ? t.settings.keyboard.scopeRequiresShortcut
                          : shortcut.global
                            ? t.settings.keyboard.scopeGlobalHint
                            : t.settings.keyboard.scopeAppHint
                      }
                      placement="bottom"
                    >
                      <div
                        className={`toggle${shortcut.accelerator.trim() ? '' : ' disabled'}`}
                        style={{ margin: 0 }}
                      >
                        <Toggle
                          checked={shortcut.global}
                          disabled={!shortcut.accelerator.trim()}
                          label={
                            shortcut.global
                              ? t.settings.keyboard.scopeGlobal
                              : t.settings.keyboard.scopeApp
                          }
                          onChange={(next) => {
                            const cur = localRef.current.shortcuts
                            const newShortcuts = { ...cur }
                            newShortcuts[key as keyof KeyboardShortcuts] = {
                              ...cur[key as keyof KeyboardShortcuts],
                              global: next
                            }
                            updateShortcuts(newShortcuts)
                          }}
                        />
                        <span
                          style={{
                            fontSize: 11,
                            color: 'var(--text-secondary)',
                            display: 'inline-block',
                            minWidth: 42,
                            textAlign: 'left'
                          }}
                        >
                          {shortcut.global
                            ? t.settings.keyboard.scopeGlobal
                            : t.settings.keyboard.scopeApp}
                        </span>
                      </div>
                    </Tooltip>
                  )}
                </div>
              ))}

              <button
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: 11, marginTop: 12 }}
                onClick={async () => {
                  const confirmed = await confirm({
                    title: t.settings.keyboard.resetToDefaults,
                    message: t.settings.keyboard.resetConfirmMsg,
                    confirmText: t.settings.keyboard.resetToDefaults,
                    cancelText: t.sidebar.cancel,
                    variant: 'warning'
                  })
                  if (!confirmed) return
                  const result = (await window.api.resetShortcuts()) as {
                    ok?: boolean
                    shortcuts?: KeyboardShortcuts
                  }
                  if (result?.shortcuts) {
                    persist({ ...localRef.current, shortcuts: result.shortcuts })
                  }
                }}
              >
                {t.settings.keyboard.resetToDefaults}
              </button>
            </div>
          )}

          {activeTab === 'backupMaintenance' && (
            <>
              <div className="settings-card">
                <CardTitle icon={ShieldCheck} accent={TAB_META.backupMaintenance.accent}>
                  {t.settings.autoBackup.title}
                </CardTitle>
                <p className="settings-card-hint">{t.settings.autoBackup.explanation}</p>

                <label className="toggle" style={{ marginBottom: 14 }}>
                  <Toggle
                    checked={Boolean((local.autoBackup || DEFAULT_SETTINGS.autoBackup).enabled)}
                    onChange={(next) => {
                      const cur = local.autoBackup || DEFAULT_SETTINGS.autoBackup
                      update({ autoBackup: { ...cur, enabled: next } })
                    }}
                    label={t.settings.autoBackup.enabled}
                  />
                  <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 600 }}>
                    {t.settings.autoBackup.enabled}
                  </span>
                </label>

                {(local.autoBackup || DEFAULT_SETTINGS.autoBackup).enabled && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label" htmlFor="settings-backup-frequency">
                        {t.settings.autoBackup.frequency}
                      </label>
                      <select
                        id="settings-backup-frequency"
                        className="form-select"
                        value={(local.autoBackup || DEFAULT_SETTINGS.autoBackup).frequency}
                        onChange={(e) => {
                          const cur = local.autoBackup || DEFAULT_SETTINGS.autoBackup
                          update({
                            autoBackup: { ...cur, frequency: e.target.value as AutoBackupFrequency }
                          })
                        }}
                      >
                        <option value="onStartup">
                          {t.settings.autoBackup.frequencies.onStartup}
                        </option>
                        <option value="daily">{t.settings.autoBackup.frequencies.daily}</option>
                        <option value="weekly">{t.settings.autoBackup.frequencies.weekly}</option>
                        <option value="monthly">{t.settings.autoBackup.frequencies.monthly}</option>
                      </select>
                    </div>

                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">{t.settings.autoBackup.maxBackups}</label>
                      <input
                        className="form-input"
                        type="number"
                        min={1}
                        max={50}
                        value={(local.autoBackup || DEFAULT_SETTINGS.autoBackup).maxBackups}
                        onChange={(e) => {
                          const cur = local.autoBackup || DEFAULT_SETTINGS.autoBackup
                          update(
                            {
                              autoBackup: {
                                ...cur,
                                maxBackups: Math.max(1, Number(e.target.value) || 3)
                              }
                            },
                            300
                          )
                        }}
                      />
                      <span
                        style={{
                          fontSize: 11,
                          color: 'var(--text-muted)',
                          marginTop: 3,
                          display: 'block'
                        }}
                      >
                        {t.settings.autoBackup.maxBackupsHint}
                      </span>
                    </div>

                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">{t.settings.autoBackup.backupLocation}</label>
                      <div
                        style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}
                      >
                        <input
                          className="form-input"
                          type="text"
                          readOnly
                          value={
                            (local.autoBackup || DEFAULT_SETTINGS.autoBackup).customPath ||
                            t.settings.autoBackup.defaultLocation
                          }
                          style={{ flex: 1, opacity: 0.85, cursor: 'default' }}
                        />
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ fontSize: 12 }}
                          onClick={handlePickBackupFolder}
                        >
                          <FolderOpen size={13} />
                          {t.settings.autoBackup.browseFolder}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ fontSize: 12 }}
                          onClick={handleOpenBackupFolder}
                        >
                          <HardDrive size={13} />
                          {t.settings.autoBackup.openFolder}
                        </button>
                        {!!(local.autoBackup || DEFAULT_SETTINGS.autoBackup).customPath && (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ fontSize: 12 }}
                            onClick={handleResetBackupFolder}
                          >
                            <RotateCcw size={13} />
                            {t.settings.autoBackup.resetLocation}
                          </button>
                        )}
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: 'var(--bg-1)',
                        border: '1px solid var(--border-muted)',
                        borderRadius: 'var(--radius)',
                        padding: '10px 12px',
                        marginTop: 4
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          {t.settings.autoBackup.status.lastBackup.replace(
                            '{time}',
                            formatBackupTime(
                              (local.autoBackup || DEFAULT_SETTINGS.autoBackup).lastBackupTime
                            )
                          )}
                        </span>
                        {autoBackupsList.length > 0 && (
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {plural(
                              pluralFamily(t.settings.autoBackup.status, 'backupCount'),
                              autoBackupsList.length,
                              language
                            ).replace(
                              '{size}',
                              formatFileSize(
                                autoBackupsList.reduce((acc, f) => acc + f.sizeBytes, 0)
                              )
                            )}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ fontSize: 12 }}
                        onClick={handleRunAutoBackup}
                        disabled={runningAutoBackup}
                      >
                        {runningAutoBackup ? (
                          <div className="spinner" style={{ width: 13, height: 13 }} />
                        ) : (
                          <Save size={13} />
                        )}
                        {runningAutoBackup
                          ? t.settings.autoBackup.runningBackup
                          : t.settings.autoBackup.runNowBtn}
                      </button>
                    </div>

                    {/* Available Automatic Backups List */}
                    <div style={{ marginTop: 8 }}>
                      <label
                        className="form-label"
                        style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}
                      >
                        <History size={13} />
                        {t.settings.autoBackup.recentBackups}
                      </label>

                      {loadingAutoBackups ? (
                        <div style={{ padding: '12px 0', textAlign: 'center' }}>
                          <div
                            className="spinner"
                            style={{ width: 16, height: 16, margin: '0 auto' }}
                          />
                        </div>
                      ) : autoBackupsList.length === 0 ? (
                        <p
                          className="settings-card-hint"
                          style={{ margin: 0, fontStyle: 'italic' }}
                        >
                          {t.settings.autoBackup.status.noBackups}
                        </p>
                      ) : (
                        <div className="auto-backups-list">
                          {autoBackupsList.map((item) => (
                            <div key={item.filePath} className="auto-backup-item">
                              <div className="auto-backup-info">
                                <div className="auto-backup-filename" title={item.filename}>
                                  {item.filename}
                                </div>
                                <div className="auto-backup-meta">
                                  <span>{formatBackupTime(item.timestamp)}</span>
                                  <span className="auto-backup-badge">
                                    {formatFileSize(item.sizeBytes)}
                                  </span>
                                </div>
                              </div>
                              <div className="auto-backup-actions">
                                <button
                                  type="button"
                                  className="btn btn-secondary"
                                  style={{ fontSize: 11, padding: '4px 8px', height: 26 }}
                                  onClick={() => handleRestoreAutoBackup(item)}
                                  disabled={actionFile === item.filePath}
                                >
                                  {actionFile === item.filePath ? (
                                    <div className="spinner" style={{ width: 11, height: 11 }} />
                                  ) : (
                                    <Download size={12} />
                                  )}
                                  {t.settings.autoBackup.restoreBtn}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary"
                                  style={{
                                    fontSize: 11,
                                    padding: '4px 6px',
                                    height: 26,
                                    color: 'var(--red)'
                                  }}
                                  onClick={() => handleDeleteAutoBackup(item)}
                                  disabled={actionFile === item.filePath}
                                  title={t.settings.autoBackup.deleteBtn}
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="settings-card">
                <CardTitle icon={Save} accent={TAB_META.backupMaintenance.accent}>
                  {t.settings.backupData.backupsSection}
                </CardTitle>
                <p className="settings-card-hint">{t.settings.backup.explanation}</p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={handleExportBackup}>
                    <Upload size={14} />
                    {t.settings.backup.exportBtn}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleImportBackup}
                    disabled={importing}
                  >
                    {importing ? (
                      <div className="spinner" style={{ width: 13, height: 13 }} />
                    ) : (
                      <Download size={14} />
                    )}
                    {t.settings.backup.importBtn}
                  </button>
                </div>
              </div>

              <div className="settings-card">
                <CardTitle icon={FolderOpen} accent={TAB_META.backupMaintenance.accent}>
                  {t.settings.backupData.feedListsSection}
                </CardTitle>
                <p className="settings-card-hint">{t.settings.backupData.opmlExplanation}</p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleImportOpml}
                    disabled={opmlImporting}
                  >
                    {opmlImporting ? (
                      <div className="spinner" style={{ width: 13, height: 13 }} />
                    ) : (
                      <Download size={14} />
                    )}
                    {t.settings.backupData.importOpml}
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={handleExportOpml}>
                    <Upload size={14} />
                    {t.settings.backupData.exportOpml}
                  </button>
                </div>
              </div>

              <div className="settings-card" ref={maintenanceCardRef}>
                <CardTitle icon={Wrench} accent={TAB_META.backupMaintenance.accent}>
                  {t.settings.maintenance.title}
                </CardTitle>
                <p className="settings-card-hint">{t.settings.maintenance.explanation}</p>
                <p className="settings-card-hint">{t.settings.maintenance.trashRetention}</p>

                <div className="form-group" style={{ marginTop: 14 }}>
                  <label className="form-label" htmlFor="settings-cleanup-scope">
                    {t.settings.maintenance.scopeLabel}
                  </label>
                  <select
                    id="settings-cleanup-scope"
                    className="form-select"
                    value={local.cleanupScope ?? 'all'}
                    onChange={(e) => update({ cleanupScope: e.target.value as CleanupScope })}
                  >
                    <option value="all">{t.settings.maintenance.scopeAll}</option>
                    <option value="read">{t.settings.maintenance.scopeRead}</option>
                    <option value="unread">{t.settings.maintenance.scopeUnread}</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">{t.settings.maintenance.deleteOlder}</label>
                  <input
                    className="form-input"
                    type="number"
                    min={1}
                    value={local.cleanupReadDays}
                    onChange={(e) =>
                      update({ cleanupReadDays: Math.max(1, Number(e.target.value)) }, 300)
                    }
                  />
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                    margin: '14px 0 16px 0'
                  }}
                >
                  <label
                    className="toggle"
                    style={{
                      margin: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 10,
                      cursor: 'pointer',
                      userSelect: 'none'
                    }}
                  >
                    <Toggle
                      checked={Boolean(local.autoCleanup)}
                      onChange={(next) => update({ autoCleanup: next })}
                      label={t.settings.maintenance.autoClean}
                    />
                    <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                      {t.settings.maintenance.autoClean}
                    </span>
                  </label>

                  <label
                    className="toggle"
                    style={{
                      margin: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 10,
                      cursor: 'pointer',
                      userSelect: 'none'
                    }}
                  >
                    <Toggle
                      checked={local.cleanupShowBanner !== false}
                      onChange={(next) => update({ cleanupShowBanner: next })}
                      label={t.settings.maintenance.showBanner}
                    />
                    <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                      {t.settings.maintenance.showBanner}
                    </span>
                  </label>
                </div>

                {local.autoCleanup &&
                  (local.cleanupScope ?? 'all') !== 'read' &&
                  local.cleanupReadDays <= 7 && (
                    <div className="settings-cleanup-warning" role="note">
                      <AlertTriangle
                        size={15}
                        className="settings-cleanup-warning-icon"
                        aria-hidden="true"
                      />
                      <span>{t.settings.maintenance.aggressiveCleanupWarning}</span>
                    </div>
                  )}

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4 }}>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={isCleaning}
                    style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    onClick={async () => {
                      const confirmed = await confirm({
                        title: t.settings.maintenance.runCleanBtn,
                        message: t.settings.maintenance.cleanConfirmMsg,
                        confirmText: t.settings.maintenance.runCleanBtn,
                        cancelText: t.sidebar.cancel,
                        variant: 'danger'
                      })
                      if (!confirmed) return
                      setCleanupError(null)
                      setIsCleaning(true)
                      try {
                        const res = await window.api.cleanup(
                          local.cleanupReadDays,
                          local.cleanupScope ?? 'all'
                        )
                        if (res?.ok) {
                          setCleanupStatus({
                            deletedArticles: res.deletedArticles,
                            purgedTrash: res.purgedTrash
                          })
                          await Promise.all([
                            useFeedsStore.getState().loadAll(),
                            useArticlesStore.getState().refresh()
                          ])
                          if (local.cleanupShowBanner !== false) {
                            useUIStore.getState().setCleanupNotice({
                              deletedArticles: res.deletedArticles,
                              purgedTrash: res.purgedTrash,
                              manual: true
                            })
                          }
                        }
                      } catch (err) {
                        console.error('Failed to cleanup database:', err)
                        setCleanupError(t.settings.maintenance.cleanFailed)
                      } finally {
                        setIsCleaning(false)
                      }
                    }}
                  >
                    {isCleaning && <RefreshCw size={13} className="spin" />}
                    {isCleaning
                      ? t.settings.maintenance.runningClean
                      : t.settings.maintenance.runCleanBtn}
                  </button>
                </div>

                {cleanupError && (
                  <div
                    role="alert"
                    style={{
                      marginTop: 14,
                      padding: '10px 14px',
                      borderRadius: 'var(--radius)',
                      background: 'color-mix(in srgb, var(--red) 12%, transparent)',
                      border: '1px solid color-mix(in srgb, var(--red) 35%, transparent)',
                      color: 'var(--text-primary)',
                      fontSize: 13,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10
                    }}
                  >
                    <span>{cleanupError}</span>
                    <button
                      type="button"
                      onClick={() => setCleanupError(null)}
                      aria-label={t.common.close}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-secondary)',
                        cursor: 'pointer',
                        padding: 4,
                        display: 'inline-flex',
                        alignItems: 'center'
                      }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}

                {cleanupStatus && (
                  <div
                    style={{
                      marginTop: 14,
                      padding: '10px 14px',
                      borderRadius: 'var(--radius)',
                      background: 'rgba(63, 185, 80, 0.12)',
                      border: '1px solid rgba(63, 185, 80, 0.3)',
                      color: 'var(--text-primary)',
                      fontSize: 13,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <CheckCircle size={16} style={{ color: 'var(--green)', flexShrink: 0 }} />
                      <span>
                        {cleanupStatus.deletedArticles > 0 && cleanupStatus.purgedTrash > 0
                          ? plural(
                              pluralFamily(t.settings.maintenance, 'cleanSuccess'),
                              cleanupStatus.deletedArticles,
                              language,
                              cleanupStatus.deletedArticles.toLocaleString()
                            ).replace('{trash}', cleanupStatus.purgedTrash.toLocaleString())
                          : cleanupStatus.deletedArticles > 0
                            ? plural(
                                pluralFamily(t.settings.maintenance, 'cleanSuccessNoTrash'),
                                cleanupStatus.deletedArticles,
                                language,
                                cleanupStatus.deletedArticles.toLocaleString()
                              )
                            : t.settings.maintenance.cleanNoArticles}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCleanupStatus(null)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-secondary)',
                        cursor: 'pointer',
                        padding: 4,
                        display: 'inline-flex',
                        alignItems: 'center'
                      }}
                      title={t.common.close}
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}
              </div>

              <div className="settings-card">
                <CardTitle icon={FolderOpen} accent={TAB_META.backupMaintenance.accent}>
                  {t.settings.backupData.storageSection}
                </CardTitle>
                <p className="settings-card-hint">{t.settings.backupData.storageExplanation}</p>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{
                    fontSize: 12,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    marginBottom: 14
                  }}
                  onClick={() => window.api.openDataFolder()}
                >
                  <FolderOpen size={14} />
                  {t.settings.backupData.openDataFolder}
                </button>
              </div>

              <div className="settings-card">
                <CardTitle icon={Stethoscope} accent={TAB_META.backupMaintenance.accent}>
                  {t.sidebar.feedsDoctor}
                </CardTitle>
                <p className="settings-card-hint">{t.doctor.explanation}</p>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 8 }}
                  onClick={() => openPanel('doctor')}
                >
                  <Stethoscope size={14} />
                  {t.sidebar.feedsDoctor}
                </button>
              </div>

              <div className="settings-card settings-card-danger">
                <CardTitle icon={Trash2} accent={TAB_META.backupMaintenance.accent} danger>
                  {t.settings.backupData.dangerSection}
                </CardTitle>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 14,
                      flexWrap: 'wrap'
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 600 }}>
                        {t.settings.backupData.resetSettingsTitle}
                      </div>
                      <p className="settings-card-hint" style={{ margin: '4px 0 0' }}>
                        {t.settings.backupData.resetSettingsExplanation}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-danger"
                      style={{ fontSize: 12 }}
                      onClick={handleResetSettings}
                    >
                      <RotateCcw size={14} />
                      {t.settings.backupData.resetSettingsButton}
                    </button>
                  </div>

                  <div
                    style={{
                      borderTop: '1px solid var(--border-muted)',
                      paddingTop: 14,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 14,
                      flexWrap: 'wrap'
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 600 }}>
                        {t.settings.backupData.deleteFeedsTitle}
                      </div>
                      <p className="settings-card-hint" style={{ margin: '4px 0 0' }}>
                        {t.settings.backupData.deleteFeedsExplanation}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-danger"
                      style={{ fontSize: 12 }}
                      onClick={handleDeleteAllFeeds}
                      disabled={feeds.length === 0}
                    >
                      <Trash2 size={14} />
                      {t.settings.backupData.deleteFeedsButton}
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      <footer className="settings-app-footer">
        <Tooltip label={t.topBar.about} placement="top">
          <button type="button" className="settings-footer-brand" onClick={handleOpenAbout}>
            <span className="settings-footer-brand-line">
              <img src={logoPng} alt="" aria-hidden="true" draggable={false} />
              <span>
                CyberFeeds{' '}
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
