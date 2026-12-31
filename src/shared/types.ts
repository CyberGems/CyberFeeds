// Shared types — used by both main process and renderer
// This file intentionally has no Electron/Node imports

import { DEFAULT_INTERFACE_SCALE } from './interface-scale'
import {
  DEFAULT_NOTIFICATION_DURATION_MS,
  DEFAULT_NOTIFICATION_SCALE,
  DEFAULT_NOTIFICATION_WIDTH
} from './notification-size'
import { DEFAULT_COLOR_INTENSITY, type TintId } from './tints'
import type { ThemeId } from './themes'

/**
 * Stored language setting. The registry widens the codes to `string`, so this
 * alias documents the intent without repeating the list; the set of accepted
 * values is enforced by `isSupportedLanguage` in `languages.ts`.
 */
export type LanguageCode = string

export interface Folder {
  id: string
  name: string
  sortOrder: number
}

export interface Feed {
  id: string
  title: string
  url: string
  link?: string
  folderId: string
  icon?: string
  lastFetched?: number
  errorCount: number
  disabled?: boolean
}

/** Result of the Add Feed preview: a parsed feed, or the reason it failed. */
export interface FeedPreview {
  title?: string
  description?: string
  link?: string
  icon?: string
  items?: { title?: string; pubDate?: string; link?: string }[]
  error?: string
}

/** Backup file contents: the whole configuration plus starred articles. */
export interface BackupData {
  version: number
  settings: AppSettings
  folders: Folder[]
  feeds: Feed[]
  starredArticles: Article[]
}

/** Article produced by the feed worker, before it is written to the database. */
export interface ParsedArticle {
  id: string
  feedId: string
  title: string
  link: string
  pubDate: number
  content: string
  snippet: string
  author?: string
  guid: string
  thumbnail?: string
}

/** Article snapshot sent from the reader to the PDF exporter. */
export interface ExportArticlePdfPayload {
  title: string
  link: string
  feedTitle?: string
  author?: string
  dateText: string
  contentHtml: string
  language: string
}

export interface ExportArticlePdfResult {
  ok?: boolean
  canceled?: boolean
  error?: string
}

export interface DetectedBrowser {
  id: string
  name: string
  path: string
}

export interface Article {
  id: string
  feedId: string
  feedTitle?: string
  feedIcon?: string
  title: string
  link: string
  pubDate: number
  content: string
  snippet: string
  author?: string
  read: number // 0 | 1
  starred: number // 0 | 1
  pinnedAt?: number | null
  deletedAt?: number | null
  guid: string
  thumbnail?: string
  hasVideo?: number
}

export interface NotificationHistoryItem {
  id: string
  title: string
  body: string
  link: string
  feedName: string
  icon?: string
  thumbnail?: string
  articleId?: string
  feedId?: string
  /** Article publication time (epoch ms). */
  createdAt: number
  /** Notification receipt time (epoch ms). Falls back to `createdAt` for legacy rows. */
  receivedAt?: number
}

export type CleanupScope = 'all' | 'read' | 'unread'

export interface AppSettings {
  theme: ThemeId
  /** Accent tint. Unknown or missing values fall back to cyan. */
  tint: TintId
  /** Accent intensity, 0 to 100 in steps of 5. 100 is the certified tint. */
  colorIntensity: number
  layout: 'three-panel' | 'two-panel' | 'one-panel' | 'horizontal-split'
  language: LanguageCode
  onboardingDone: boolean
  hasSeenTrayPinTip?: boolean
  pollingInterval: number
  autoStart: boolean
  startMinimized: boolean
  autoUpdate: boolean
  minimizeToTray: boolean
  closeChoiceRemembered: boolean
  showArticleThumbnails: boolean
  customBrowserPath: string
  unreadOnly: boolean
  compactArticleList: boolean
  cleanupReadDays: number
  cleanupScope: CleanupScope
  cleanupShowBanner: boolean
  autoCleanup: boolean
  readerFallback: boolean
  readingFontSize: number
  readingLineHeight: number
  readingMaxWidth: number
  interfaceScale: number
  sidebarFontSize: number // px — controls sidebar items font size
  listFontSize: number // px — controls article list font size
  notifications: NotificationSettings
  pollingEnabled: boolean
  fetchOnStartup: boolean
  fetchOnStartupDelay: number
  pollOnlyWhenUnfocused: boolean
  shortcuts: KeyboardShortcuts
  autoFetchFullContent: boolean
  instantSearch: boolean
  recentSearches: string[]
  selectionToolbarEnabled: boolean
  autoPlayYouTube: boolean
  userName: string
  showWelcomeGreeting: boolean
  showSuitePromo: boolean
  openArticlesInTabs: boolean
  articleTabsSession: 'restore' | 'clean'
  filters: FilterSettings
  autoBackup: AutoBackupSettings
}

export type AutoBackupFrequency = 'onStartup' | 'daily' | 'weekly' | 'monthly'

export interface AutoBackupSettings {
  enabled: boolean
  frequency: AutoBackupFrequency
  maxBackups: number
  customPath: string
  lastBackupTime: number | null
}

export interface AutoBackupFileInfo {
  filename: string
  filePath: string
  timestamp: number
  sizeBytes: number
}

export interface FilterSettings {
  priorityKeywords: string[]
  muteKeywords: string[]
  muteAction: 'hide' | 'autoRead'
}

export interface ArticleQuery {
  feedId?: string
  unreadOnly?: boolean
  readOnly?: boolean
  starredOnly?: boolean
  trashOnly?: boolean
  search?: string
  timeRange?: 'today' | '24h' | 'week'
  hasVideo?: boolean
  priorityKeywords?: string[]
  muteKeywords?: string[]
  limit?: number
  offset?: number
}

export type NotificationDisplayMode = 'automatic' | 'detailed' | 'compact'

export interface NotificationSettings {
  enabled: boolean
  position:
    'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'
  displayId: number
  displayBounds?: { x: number; y: number; width: number; height: number } // For stable display matching
  marginX: number
  marginY: number
  maxWidth: number
  /** Proportional zoom percentage applied to the notification popup (80–130). */
  popupScale: number
  /** Logical base popup width in pixels before scaling (360–640). */
  popupWidth: number
  /** Maximum popup height as a percentage of the selected display work area. */
  maxHeight: number
  duration: number
  fontSize: number
  opacity: number
  soundEnabled: boolean
  soundFile: string | null
  maxStack: number
  feedFilters: string[]
  keywordFilters: string[]
  snoozedUntil: number | null
  /** Minutes applied by the single snooze button on notification cards. */
  snoozeMinutes: number
  openBehavior: 'browser' | 'app'
  /** How notification cards choose between full and compact presentation. */
  displayMode: NotificationDisplayMode
  showThumbnails: boolean
  preloadImages: boolean
  disableOnFullscreen: boolean
  closeOnViewInApp: boolean
  /** If true, immediately pauses auto-dismiss even when cursor is stationary (legacy behavior). */
  alwaysPauseOnHover: boolean
  /** Maximum number of notifications kept in history. 0 means unlimited. */
  historyLimit: number
}

export interface WindowState {
  x?: number
  y?: number
  width: number
  height: number
  maximized: boolean
  /** Last display the window lived on (mixed-DPI restore). */
  displayId?: number | null
  /** Geometry of the monitor the window lived on (survives ID changes across reboots). */
  displayBounds?: { x: number; y: number; width: number; height: number } | null
}

export interface NotifierPatch {
  add?: NotificationHistoryItem[]
  remove?: string[]
}

export interface KeyboardShortcut {
  enabled: boolean
  accelerator: string
  global: boolean
}

export interface KeyboardShortcuts {
  showHide: KeyboardShortcut
  notifications: KeyboardShortcut
  settings: KeyboardShortcut
  fetch: KeyboardShortcut
}

export interface SuiteApp {
  slug: string
  name: string
  desc: string
  site: string
}

export interface TrayMenuSnapshot {
  version: string
  dev?: boolean
  windowState: 'visible' | 'minimized' | 'hidden'
  hotkey: string | null
  fetchHotkey: string | null
  settingsHotkey: string | null
  pollingEnabled: boolean
  isPolling: boolean
  language: LanguageCode
  theme: string
  tint: TintId
  colorIntensity: number
  showSuitePromo: boolean
  suiteApps: SuiteApp[]
  flyoutSide?: 'left' | 'right'
  verticalAlign?: 'bottom' | 'top'
}

export interface TrayPinTipState {
  language: string
  theme: AppSettings['theme']
  tint: TintId
  colorIntensity: number
  automatic: boolean
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  tint: 'cyan',
  colorIntensity: DEFAULT_COLOR_INTENSITY,
  layout: 'three-panel',
  language: 'en',
  onboardingDone: false,
  hasSeenTrayPinTip: false,
  pollingInterval: 15,
  autoStart: false,
  startMinimized: false,
  autoUpdate: true,
  minimizeToTray: true,
  closeChoiceRemembered: false,
  showArticleThumbnails: true,
  customBrowserPath: '',
  unreadOnly: false,
  compactArticleList: false,
  cleanupReadDays: 30,
  cleanupScope: 'all',
  cleanupShowBanner: true,
  autoCleanup: false,
  readerFallback: true,
  readingFontSize: 16,
  readingLineHeight: 1.7,
  readingMaxWidth: 720,
  interfaceScale: DEFAULT_INTERFACE_SCALE,
  sidebarFontSize: 13,
  listFontSize: 13,
  notifications: {
    enabled: true,
    position: 'bottom-left',
    displayId: -1,
    marginX: 16,
    marginY: 16,
    maxWidth: 360,
    popupScale: DEFAULT_NOTIFICATION_SCALE,
    popupWidth: DEFAULT_NOTIFICATION_WIDTH,
    // Percentage of the display work area reserved for the popup.
    maxHeight: 65,
    duration: DEFAULT_NOTIFICATION_DURATION_MS,
    fontSize: 13,
    opacity: 0.97,
    soundEnabled: true,
    soundFile: null,
    maxStack: 2,
    feedFilters: [],
    keywordFilters: [],
    snoozedUntil: null,
    snoozeMinutes: 30,
    openBehavior: 'app',
    displayMode: 'automatic',
    showThumbnails: true,
    preloadImages: true,
    disableOnFullscreen: true,
    closeOnViewInApp: false,
    alwaysPauseOnHover: false,
    historyLimit: 1000
  },
  pollingEnabled: true,
  fetchOnStartup: true,
  fetchOnStartupDelay: 15,
  pollOnlyWhenUnfocused: false,
  shortcuts: {
    // Default: only one hotkey enabled by default.
    // Show/Hide (tray + global shortcut): Alt+Shift+R, following the suite
    // pattern Alt+Shift+X (Clock C, Files F, Go G, Launcher L, Notes N,
    // Snap A, Tray T).
    showHide: { enabled: true, accelerator: 'Alt+Shift+R', global: true },

    // Disabled by default: no accelerators so they don't appear unless the
    // user sets them. Their scope defaults to Global: these actions exist to
    // be used from any app.
    notifications: { enabled: false, accelerator: '', global: true },
    settings: { enabled: false, accelerator: '', global: true },
    fetch: { enabled: false, accelerator: '', global: true }
  },
  autoFetchFullContent: true,
  instantSearch: true,
  recentSearches: [],
  selectionToolbarEnabled: true,
  autoPlayYouTube: false,
  userName: '',
  showWelcomeGreeting: true,
  showSuitePromo: true,
  openArticlesInTabs: true,
  articleTabsSession: 'restore',
  filters: {
    priorityKeywords: [],
    muteKeywords: [],
    muteAction: 'hide'
  },
  autoBackup: {
    enabled: true,
    frequency: 'daily',
    maxBackups: 3,
    customPath: '',
    lastBackupTime: null
  }
}
