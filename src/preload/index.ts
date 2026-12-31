import { contextBridge, ipcRenderer, webFrame } from 'electron'
import type { NotificationHistoryItem } from '../shared/types'
import type { TextEditCommand } from '../shared/text-edit'
import type { PendingUpdate, UpdateCheckResult } from '../shared/update'

type NotificationBatchPayload = {
  items: NotificationHistoryItem[]
  totalCount: number
}

const api = {
  setZoomFactor: (factor: number) => {
    const safeFactor = Number.isFinite(factor) ? Math.min(1.25, Math.max(0.8, factor)) : 1
    webFrame.setZoomFactor(safeFactor)
  },

  // Feeds
  getFeeds: () => ipcRenderer.invoke('feeds:getAll'),
  addFeed: (url: string, folderId: string, customTitle?: string) =>
    ipcRenderer.invoke('feeds:add', url, folderId, customTitle),
  deleteAllFeeds: () => ipcRenderer.invoke('feeds:deleteAll'),
  previewFeed: (url: string) => ipcRenderer.invoke('feeds:preview', url),
  updateFeed: (id: string, changes: object) => ipcRenderer.invoke('feeds:update', id, changes),
  deleteFeed: (id: string) => ipcRenderer.invoke('feeds:delete', id),
  fetchFeed: (id: string) => ipcRenderer.invoke('feeds:fetchOne', id),
  fetchAllFeeds: () => ipcRenderer.invoke('feeds:fetchAll'),
  fetchFolder: (id: string) => ipcRenderer.invoke('feeds:fetchFolder', id),
  togglePauseFeed: (id: string) => ipcRenderer.invoke('feeds:togglePause', id),
  togglePauseFolder: (id: string) => ipcRenderer.invoke('feeds:togglePauseFolder', id),

  // Folders
  getFolders: () => ipcRenderer.invoke('folders:getAll'),
  addFolder: (name: string) => ipcRenderer.invoke('folders:add', name),
  updateFolder: (id: string, name: string) => ipcRenderer.invoke('folders:update', id, name),
  deleteFolder: (id: string) => ipcRenderer.invoke('folders:delete', id),
  reorderFolders: (ids: string[]) => ipcRenderer.invoke('folders:reorder', ids),

  // Articles
  getArticles: (query: object) => ipcRenderer.invoke('articles:get', query),
  getArticleCount: (query: object) => ipcRenderer.invoke('articles:getCount', query),
  getTrashCount: () => ipcRenderer.invoke('articles:getTrashCount'),
  getUnreadCounts: () =>
    ipcRenderer.invoke('articles:getUnreadCounts') as Promise<{
      unread: Record<string, number>
      total: Record<string, number>
      starred: number
      all: number
    }>,
  getTodayArticles: () => ipcRenderer.invoke('articles:getToday'),
  markRead: (id: string, read: boolean) => ipcRenderer.invoke('articles:markRead', id, read),
  markAllRead: (feedId?: string) => ipcRenderer.invoke('articles:markAllRead', feedId),
  markAllFilteredRead: (query?: object | boolean) =>
    ipcRenderer.invoke('articles:markAllFilteredRead', query),
  deleteAllActiveArticles: (starredOnly?: boolean) =>
    ipcRenderer.invoke('articles:deleteAllActive', starredOnly),
  deleteAllFilteredArticles: (query?: object) =>
    ipcRenderer.invoke('articles:deleteAllFiltered', query),
  unstarAllArticles: () => ipcRenderer.invoke('articles:unstarAll'),
  starArticle: (id: string, starred: boolean) => ipcRenderer.invoke('articles:star', id, starred),
  pinArticle: (id: string, pinned: boolean, pinnedAt?: number) =>
    ipcRenderer.invoke('articles:pin', id, pinned, pinnedAt) as Promise<{
      ok: boolean
      pinnedAt: number | null
    }>,
  deleteArticle: (id: string) => ipcRenderer.invoke('articles:delete', id),
  deleteMultipleArticles: (ids: string[]) => ipcRenderer.invoke('articles:deleteMultiple', ids),
  restoreArticle: (id: string) => ipcRenderer.invoke('articles:restore', id),
  restoreMultipleArticles: (ids: string[]) => ipcRenderer.invoke('articles:restoreMultiple', ids),
  restoreAllTrash: () => ipcRenderer.invoke('articles:restoreAllTrash'),
  purgeArticle: (id: string) => ipcRenderer.invoke('articles:purge', id),
  purgeMultipleArticles: (ids: string[]) => ipcRenderer.invoke('articles:purgeMultiple', ids),
  emptyTrash: () => ipcRenderer.invoke('articles:emptyTrash'),
  fetchArticleContent: (id: string) => ipcRenderer.invoke('articles:fetchContent', id),
  resolveArticleThumbnails: (ids: string[]) =>
    ipcRenderer.invoke('articles:resolveThumbnails', ids) as Promise<
      { id: string; thumbnail: string }[]
    >,
  getArticleById: (id: string) => ipcRenderer.invoke('articles:getById', id),
  exportArticlePdf: (payload: import('../shared/types').ExportArticlePdfPayload) =>
    ipcRenderer.invoke('articles:exportPdf', payload) as Promise<
      import('../shared/types').ExportArticlePdfResult
    >,

  // Settings
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (s: object) => ipcRenderer.invoke('settings:save', s),
  togglePolling: () => ipcRenderer.invoke('settings:togglePolling'),

  // Keyboard Shortcuts
  updateShortcuts: (shortcuts: object) => ipcRenderer.invoke('shortcuts:update', shortcuts),
  resetShortcuts: () => ipcRenderer.invoke('shortcuts:reset'),

  // Notifications
  getNotificationHistory: (limit?: number) => ipcRenderer.invoke('notifications:getHistory', limit),
  getNotificationHistoryCount: () =>
    ipcRenderer.invoke('notifications:getTotalCount') as Promise<number>,
  clearNotificationHistory: () => ipcRenderer.invoke('notifications:clearHistory'),
  markNotificationsChecked: (ts?: number) => ipcRenderer.invoke('notifications:markChecked', ts),
  previewNotification: (notifSettings?: object, playSound?: boolean) =>
    ipcRenderer.invoke('notifier:preview', notifSettings, playSound),

  // OPML
  importOpml: () => ipcRenderer.invoke('opml:import'),
  exportOpml: () => ipcRenderer.invoke('opml:export'),

  // Shell
  openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url),
  starRepository: () => ipcRenderer.invoke('github:star'),
  copyImageToClipboard: (imageUrl: string) => ipcRenderer.invoke('clipboard:copyImage', imageUrl),
  copyImageAt: (x: number, y: number) => ipcRenderer.invoke('clipboard:copyImageAt', x, y),
  writeImageBuffer: (buffer: ArrayBuffer) =>
    ipcRenderer.invoke('clipboard:writeImageBuffer', buffer),
  pickBrowser: () => ipcRenderer.invoke('app:pickBrowser'),
  detectBrowsers: () =>
    ipcRenderer.invoke('app:detectBrowsers') as Promise<
      import('../shared/types').DetectedBrowser[]
    >,

  // Displays
  getDisplays: () => ipcRenderer.invoke('displays:getAll'),

  // App
  getVersions: () => ipcRenderer.invoke('app:getVersions'),
  cleanup: (days?: number, scope?: import('../shared/types').CleanupScope) =>
    ipcRenderer.invoke('app:cleanup', days, scope) as Promise<{
      ok: boolean
      deletedArticles: number
      purgedTrash: number
    }>,
  exportBackup: () => ipcRenderer.invoke('app:exportBackup'),
  importBackup: () => ipcRenderer.invoke('app:importBackup'),
  runAutoBackup: () =>
    ipcRenderer.invoke('autoBackup:runNow') as Promise<{
      ok: boolean
      filePath?: string
      error?: string
    }>,
  listAutoBackups: () =>
    ipcRenderer.invoke('autoBackup:list') as Promise<
      import('../shared/types').AutoBackupFileInfo[]
    >,
  pickBackupFolder: () => ipcRenderer.invoke('autoBackup:pickFolder') as Promise<string | null>,
  openBackupFolder: () =>
    ipcRenderer.invoke('autoBackup:openFolder') as Promise<{ ok: boolean; path?: string }>,
  restoreAutoBackup: (filePath: string) =>
    ipcRenderer.invoke('autoBackup:restore', filePath) as Promise<{ ok: boolean; error?: string }>,
  deleteAutoBackup: (filePath: string) =>
    ipcRenderer.invoke('autoBackup:delete', filePath) as Promise<{ ok: boolean; error?: string }>,
  hasClipboardText: (): Promise<boolean> => ipcRenderer.invoke('textEdit:hasClipboardText'),
  runTextEdit: (command: TextEditCommand) => ipcRenderer.send('textEdit:command', command),
  showReadOnlyContextMenu: (
    linkUrl?: string,
    selectedText?: string,
    imageUrl?: string,
    titleText?: string
  ) => ipcRenderer.invoke('showReadOnlyContextMenu', linkUrl, selectedText, imageUrl, titleText),
  openDataFolder: () => ipcRenderer.invoke('app:openDataFolder'),
  scanFeeds: () => ipcRenderer.invoke('app:scanFeeds'),

  // Event listeners
  onCleanupCompleted: (cb: (data: { deletedArticles: number; purgedTrash: number }) => void) => {
    const handler = (_: unknown, data: { deletedArticles: number; purgedTrash: number }): void =>
      cb(data)
    ipcRenderer.on('cleanup:completed', handler)
    return () => {
      ipcRenderer.removeListener('cleanup:completed', handler)
    }
  },
  onArticlesUpdated: (cb: (data: { feedIds: string[] }) => void) => {
    const handler = (_: unknown, data: { feedIds: string[] }): void => cb(data)
    ipcRenderer.on('articles:updated', handler)
    return () => {
      ipcRenderer.removeListener('articles:updated', handler)
    }
  },
  onOpenArticle: (cb: (feedId: string, articleId: string) => void) => {
    const handler = (_: unknown, data: { feedId: string; articleId: string }): void =>
      cb(data.feedId, data.articleId)
    ipcRenderer.on('app:openArticle', handler)
    return () => {
      ipcRenderer.removeListener('app:openArticle', handler)
    }
  },
  onOpenSettings: (cb: (tab?: string) => void) => {
    const handler = (_: unknown, tab?: string): void => cb(tab)
    ipcRenderer.on('app:openSettings', handler)
    return () => {
      ipcRenderer.removeListener('app:openSettings', handler)
    }
  },
  onOpenAbout: (cb: (opts?: { checkUpdates?: boolean }) => void) => {
    const handler = (_: unknown, opts?: { checkUpdates?: boolean }): void => cb(opts)
    ipcRenderer.on('app:openAbout', handler)
    return () => {
      ipcRenderer.removeListener('app:openAbout', handler)
    }
  },
  onOpenShortcuts: (cb: () => void) => {
    const handler = (): void => cb()
    ipcRenderer.on('app:openShortcuts', handler)
    return () => {
      ipcRenderer.removeListener('app:openShortcuts', handler)
    }
  },
  onNewNotification: (cb: (item: NotificationHistoryItem) => void) => {
    const handler = (_: unknown, item: NotificationHistoryItem): void => cb(item)
    ipcRenderer.on('notifications:new', handler)
    return () => {
      ipcRenderer.removeListener('notifications:new', handler)
    }
  },
  onNewNotificationBatch: (cb: (payload: NotificationBatchPayload) => void) => {
    const handler = (_: unknown, payload: NotificationBatchPayload): void => cb(payload)
    ipcRenderer.on('notifications:batch', handler)
    return () => {
      ipcRenderer.removeListener('notifications:batch', handler)
    }
  },
  onOpenHistory: (cb: () => void) => {
    const handler = (): void => cb()
    ipcRenderer.on('app:openHistory', handler)
    return () => {
      ipcRenderer.removeListener('app:openHistory', handler)
    }
  },
  onPollingToggled: (cb: (pollingEnabled: boolean) => void) => {
    const handler = (_: unknown, pollingEnabled: boolean): void => cb(pollingEnabled)
    ipcRenderer.on('settings:pollingToggled', handler)
    return () => {
      ipcRenderer.removeListener('settings:pollingToggled', handler)
    }
  },
  onSettingsChanged: (cb: (settings: object) => void) => {
    const handler = (_: unknown, settings: object): void => cb(settings)
    ipcRenderer.on('settings:changed', handler)
    return () => {
      ipcRenderer.removeListener('settings:changed', handler)
    }
  },

  // Updates
  checkForUpdates: (): Promise<UpdateCheckResult> => ipcRenderer.invoke('update:check'),
  getUpdateStatus: (): Promise<PendingUpdate | null> => ipcRenderer.invoke('update:get-status'),
  downloadUpdate: (version: string): Promise<void> =>
    ipcRenderer.invoke('update:download', version),
  cancelUpdateDownload: (version: string): Promise<void> =>
    ipcRenderer.invoke('update:cancel-download', version),
  installUpdate: (version: string): Promise<void> => ipcRenderer.invoke('update:install', version),
  onUpdateStatus: (cb: (status: PendingUpdate | null) => void) => {
    const handler = (_: unknown, status: PendingUpdate | null): void => cb(status)
    ipcRenderer.on('update:status', handler)
    return () => {
      ipcRenderer.removeListener('update:status', handler)
    }
  },

  // Notifier specific
  dismissNotification: (id: string) => ipcRenderer.send('notifier:dismiss', id),
  clearAllNotifications: () => ipcRenderer.send('notifier:clearAll'),
  markNotificationRead: (articleId: string) => ipcRenderer.send('notifier:markRead', articleId),
  snoozeNotifications: (minutes: number) => ipcRenderer.send('notifier:snooze', minutes),
  muteFeedNotifications: (feedId: string) => ipcRenderer.send('notifier:muteFeed', feedId),
  openInApp: (feedId: string, articleId: string) =>
    ipcRenderer.send('notifier:openInApp', feedId, articleId),
  openHistoryInApp: () => ipcRenderer.send('notifier:openHistory'),
  openSettingsInApp: (tab?: string) => ipcRenderer.send('notifier:openSettings', tab),
  resizeNotifier: (height: number) => ipcRenderer.send('notifier:resize', height),
  setHover: (isHovering: boolean) => ipcRenderer.send('notifier:hover', isHovering),
  isCursorOverNotifierWindow: () =>
    ipcRenderer.invoke('notifier:isCursorOverWindow') as Promise<boolean>,
  pickSoundFile: () => ipcRenderer.invoke('notifications:pickSoundFile'),
  onNotifierStack: (
    cb: (
      stack: object[],
      settings: object,
      language?: string,
      unseenCount?: number,
      displayMode?: string,
      theme?: string,
      tint?: string,
      colorIntensity?: number
    ) => void
  ) => {
    const handler = (
      _: unknown,
      stack: object[],
      settings: object,
      language?: string,
      unseenCount?: number,
      displayMode?: string,
      theme?: string,
      tint?: string,
      colorIntensity?: number
    ): void => cb(stack, settings, language, unseenCount, displayMode, theme, tint, colorIntensity)
    ipcRenderer.on('notifier:stack', handler)
    return () => {
      ipcRenderer.removeListener('notifier:stack', handler)
    }
  },
  onNotifierClear: (cb: () => void) => {
    const handler = (): void => cb()
    ipcRenderer.on('notifier:clear', handler)
    return () => {
      ipcRenderer.removeListener('notifier:clear', handler)
    }
  },
  onNotifierTheme: (cb: (theme: string, tint: string, colorIntensity: number) => void) => {
    const handler = (
      _: unknown,
      payload: { theme: string; tint: string; colorIntensity?: number }
    ): void => cb(payload.theme, payload.tint, payload.colorIntensity ?? 100)
    ipcRenderer.on('notifier:theme', handler)
    return () => {
      ipcRenderer.removeListener('notifier:theme', handler)
    }
  },

  // Window controls (for custom titlebar)
  windowMinimize: () => ipcRenderer.send('window:minimize'),
  windowMaximize: () => ipcRenderer.send('window:maximize'),
  windowClose: () => ipcRenderer.send('window:close'),
  windowHide: () => ipcRenderer.send('window:hide'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  onMaximizedChange: (cb: (maximized: boolean) => void) => {
    const handler = (_: unknown, val: boolean): void => cb(val)
    ipcRenderer.on('window:maximized-change', handler)
    return () => {
      ipcRenderer.removeListener('window:maximized-change', handler)
    }
  },
  onWindowShown: (cb: () => void) => {
    const handler = (): void => cb()
    ipcRenderer.on('window:shown', handler)
    return () => {
      ipcRenderer.removeListener('window:shown', handler)
    }
  },
  onWindowHidden: (cb: () => void) => {
    const handler = (): void => cb()
    ipcRenderer.on('window:hidden', handler)
    return () => {
      ipcRenderer.removeListener('window:hidden', handler)
    }
  },

  onConfirmClose: (cb: () => void) => {
    const handler = (): void => cb()
    ipcRenderer.on('window:confirm-close', handler)
    return () => {
      ipcRenderer.removeListener('window:confirm-close', handler)
    }
  },
  respondCloseChoice: (action: 'tray' | 'quit', remember: boolean) =>
    ipcRenderer.invoke('window:close-choice', action, remember) as Promise<boolean>,

  // First paint ack — main waits for this before showing (avoids white flash)
  uiReady: () => ipcRenderer.send('ui-ready'),

  // Text translation
  translateText: (text: string, targetLang?: string) =>
    ipcRenderer.invoke('text:translate', text, targetLang) as Promise<{
      translation: string
      sourceLang: string
      targetLang: string
    } | null>,

  // System
  getUserInfo: () => ipcRenderer.invoke('system:getUserInfo') as Promise<{ username: string }>,

  // Tray Menu
  trayMenu: {
    getState: () =>
      ipcRenderer.invoke('tray:getState') as Promise<import('../shared/types').TrayMenuSnapshot>,
    action: (action: string) => ipcRenderer.invoke('tray:action', action),
    hide: () => ipcRenderer.invoke('tray:hide'),
    reportSize: (size: { width: number; height: number; prepared?: boolean }) =>
      ipcRenderer.invoke('tray:reportSize', size),
    openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url),
    starRepository: () => ipcRenderer.invoke('github:star'),
    onShow: (cb: (snapshot?: import('../shared/types').TrayMenuSnapshot) => void): (() => void) => {
      const handler = (_: unknown, snapshot?: import('../shared/types').TrayMenuSnapshot): void =>
        cb(snapshot)
      ipcRenderer.on('tray:show', handler)
      return (): void => {
        ipcRenderer.removeListener('tray:show', handler)
      }
    },
    onHide: (cb: () => void): (() => void) => {
      const handler = (): void => cb()
      ipcRenderer.on('tray:hide', handler)
      return (): void => {
        ipcRenderer.removeListener('tray:hide', handler)
      }
    },
    onReveal: (cb: () => void): (() => void) => {
      const handler = (): void => cb()
      ipcRenderer.on('tray:reveal', handler)
      return (): void => {
        ipcRenderer.removeListener('tray:reveal', handler)
      }
    }
  },

  // Tray Pinning Tip
  trayPinTip: {
    getState: () =>
      ipcRenderer.invoke('trayPin:getState') as Promise<import('../shared/types').TrayPinTipState>,
    ready: (height: number) => ipcRenderer.invoke('trayPin:ready', height),
    dismiss: (dontShow: boolean) => ipcRenderer.invoke('trayPin:dismiss', dontShow),
    openSettings: (dontShow: boolean) => ipcRenderer.invoke('trayPin:openSettings', dontShow),
    onState: (cb: (state: import('../shared/types').TrayPinTipState) => void): (() => void) => {
      const handler = (_: unknown, state: import('../shared/types').TrayPinTipState): void =>
        cb(state)
      ipcRenderer.on('trayPin:state', handler)
      return (): void => {
        ipcRenderer.removeListener('trayPin:state', handler)
      }
    }
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  ;(window as unknown as { api: typeof api }).api = api
}

export type API = typeof api
