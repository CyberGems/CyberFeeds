import type { Dispatch, FormEvent, KeyboardEvent, RefObject, SetStateAction } from 'react'
import type {
  AppSettings,
  AutoBackupFileInfo,
  DetectedBrowser,
  Feed,
  KeyboardShortcuts
} from '@shared/types'
import type { TranslationCatalog } from '@shared/translations'
import type { Panel } from '../../store/ui.store'
import type { AppearancePeekController } from '../../lib/slider-peek'
import type { DisplayInfo } from './meta'

export interface SettingsConfirmOptions {
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  variant?: 'danger' | 'warning' | 'info'
}

/**
 * Everything a settings tab needs from the panel shell: the draft settings
 * being edited, the save/coalescing helpers, and the per-tab UI state that
 * must survive the panel's lifetime. Tabs are pure renderers over this
 * contract; all shared state and persistence stay in SettingsPanel.
 */
export interface SettingsTabContext {
  local: AppSettings
  t: TranslationCatalog
  language: string
  feeds: Feed[]
  openPanel: (panel: Panel, id?: string) => void
  update: (partial: Partial<AppSettings>, debounceMs?: number) => void
  updateNotif: (partial: Partial<AppSettings['notifications']>, debounceMs?: number) => void
  persist: (next: AppSettings, debounceMs?: number) => void
  updateShortcuts: (shortcuts: KeyboardShortcuts) => void
  localRef: RefObject<AppSettings>
  confirm: (options: SettingsConfirmOptions) => Promise<boolean>

  // General
  userNameInputRef: RefObject<HTMLInputElement | null>
  handleUserNameKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void
  detectedBrowsers: DetectedBrowser[]

  // Appearance
  appearancePeek: AppearancePeekController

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
}
