import type { Dispatch, FormEvent, KeyboardEvent, RefObject, SetStateAction } from 'react'
import type {
  AppSettings,
  AutoBackupFileInfo,
  DetectedBrowser,
  Feed,
  Folder,
  KeyboardShortcuts
} from '@shared/types'
import type { TranslationCatalog } from '@shared/translations'
import type { Panel } from '../../store/ui.store'
import type { DisplayInfo } from './meta'

export interface SettingsConfirmOptions {
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  variant?: 'danger' | 'warning' | 'info'
}

export interface SettingsAlertOptions {
  title: string
  message: string
  confirmText?: string
  variant?: 'success' | 'info' | 'warning' | 'error'
}

/**
 * Everything a settings tab needs from the panel shell: the draft settings
 * being edited, the save/coalescing helpers, and the per-tab UI state that
 * must survive the panel's lifetime. Tabs are pure renderers over this
 * contract; all state and persistence stay in SettingsPanel.
 */
export interface SettingsTabContext {
  local: AppSettings
  settings: AppSettings
  t: TranslationCatalog
  language: string
  feeds: Feed[]
  folders: Folder[]
  loadAll: () => Promise<void>
  openPanel: (panel: Panel, id?: string) => void
  update: (partial: Partial<AppSettings>, debounceMs?: number) => void
  updateNotif: (partial: Partial<AppSettings['notifications']>, debounceMs?: number) => void
  persist: (next: AppSettings, debounceMs?: number) => void
  updateShortcuts: (shortcuts: KeyboardShortcuts) => void
  localRef: RefObject<AppSettings>
  confirm: (options: SettingsConfirmOptions) => Promise<boolean>
  alert: (options: SettingsAlertOptions) => Promise<void>

  // General
  userNameInputRef: RefObject<HTMLInputElement | null>
  handleUserNameKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void
  detectedBrowsers: DetectedBrowser[]

  // Appearance
  themes: Array<{ id: AppSettings['theme']; label: string }>
  peekTimer: RefObject<ReturnType<typeof setTimeout> | null>
  startPeeking: (target: HTMLElement) => void

  // Filters
  newPriorityInput: string
  setNewPriorityInput: Dispatch<SetStateAction<string>>
  newMuteInput: string
  setNewMuteInput: Dispatch<SetStateAction<string>>
  priorityKeywordError: boolean
  setPriorityKeywordError: Dispatch<SetStateAction<boolean>>
  muteKeywordError: boolean
  setMuteKeywordError: Dispatch<SetStateAction<boolean>>
  handleAddPriorityKeyword: (e?: FormEvent) => void
  handleRemovePriorityKeyword: (keyword: string) => void
  handleAddMuteKeyword: (e?: FormEvent) => void
  handleRemoveMuteKeyword: (keyword: string) => void
  handleMuteActionChange: (action: 'hide' | 'autoRead') => void

  // Numeric field validation shared by General and Notifications
  numericErrors: Record<string, boolean>
  setNumericError: (key: string, invalid: boolean) => void

  // Notifications
  displays: DisplayInfo[]
  testing: boolean
  setTesting: Dispatch<SetStateAction<boolean>>
  previewNow: (playSound?: boolean) => void
  flushNotifSizePreview: () => void
  notifSizeDirtyRef: RefObject<boolean>
  toggleIgnoredFeed: (feedId: string) => void
  ignoredFeedGroups: Array<{ id: string; name: string; feeds: Feed[] }>
  mutedCount: number
  positionCells: Array<{
    id: AppSettings['notifications']['position'] | null
    dot: 'tl' | 'tc' | 'tr' | 'bl' | 'bc' | 'br' | 'center' | null
  }>

  // Backup & Maintenance
  maintenanceCardRef: RefObject<HTMLDivElement | null>
  importing: boolean
  opmlImporting: boolean
  runningAutoBackup: boolean
  actionFile: string | null
  autoBackupsList: AutoBackupFileInfo[]
  loadingAutoBackups: boolean
  isCleaning: boolean
  setIsCleaning: Dispatch<SetStateAction<boolean>>
  cleanupStatus: { deletedArticles: number; purgedTrash: number } | null
  setCleanupStatus: Dispatch<
    SetStateAction<{ deletedArticles: number; purgedTrash: number } | null>
  >
  cleanupError: string | null
  setCleanupError: Dispatch<SetStateAction<string | null>>
  handleExportBackup: () => Promise<void>
  handleImportBackup: () => Promise<void>
  handleRunAutoBackup: () => Promise<void>
  handlePickBackupFolder: () => Promise<void>
  handleResetBackupFolder: () => void
  handleOpenBackupFolder: () => Promise<void>
  handleRestoreAutoBackup: (item: AutoBackupFileInfo) => Promise<void>
  handleDeleteAutoBackup: (item: AutoBackupFileInfo) => Promise<void>
  handleImportOpml: () => Promise<void>
  handleExportOpml: () => Promise<void>
  handleResetSettings: () => Promise<void>
  handleDeleteAllFeeds: () => Promise<void>
  formatFileSize: (bytes: number) => string
  formatBackupTime: (timestamp: number | null | undefined) => string
  appVersion: string
}
