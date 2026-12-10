import { BrowserWindow, app, ipcMain, screen, shell } from 'electron'
import path from 'path'
import { is } from '@electron-toolkit/utils'
import * as db from './db'
import { isQuitting } from './quitting'
import { openTaskbarIconSettings } from './taskbar-settings'
import { resolveLanguage } from '../shared/languages'
import { normalizeTintId } from '../shared/tints'
import type { AppSettings, TrayPinTipState } from '../shared/types'

let trayPinWin: BrowserWindow | null = null
let trayPinTimer: NodeJS.Timeout | null = null
let trayPinAutomatic = true
let trayPinIpcRegistered = false

function buildTrayPinState(automatic: boolean): TrayPinTipState {
  const settings = db.getSettings()
  return {
    language: resolveLanguage(settings.language),
    theme: settings.theme || 'dark',
    tint: normalizeTintId(settings.tint),
    automatic
  }
}

function positionTrayPinTip(win: BrowserWindow, height: number): void {
  // The tray sits on a taskbar that can live on any monitor, so follow the
  // pointer (where the user just clicked the tray) instead of assuming the
  // primary display. workArea already excludes a docked taskbar.
  const workArea = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
  const width = 380
  const clampedH = Math.max(240, Math.min(440, Math.round(height)))
  const x = Math.max(workArea.x, workArea.x + workArea.width - width - 12)
  const y = Math.max(workArea.y, workArea.y + workArea.height - clampedH - 8)
  win.setBounds({ x, y, width, height: clampedH })
}

function closeTrayPinTip(): void {
  if (trayPinWin && !trayPinWin.isDestroyed()) {
    trayPinWin.close()
  }
}

function markTrayPinTipSeen(): void {
  const current = db.getSettings()
  if (current.hasSeenTrayPinTip) return
  db.saveSettings({ ...current, hasSeenTrayPinTip: true })
}

export function registerTrayPinTipIpc(): void {
  if (trayPinIpcRegistered) return
  trayPinIpcRegistered = true

  ipcMain.handle('trayPin:getState', () => buildTrayPinState(trayPinAutomatic))

  ipcMain.handle('trayPin:ready', (event, height: number) => {
    if (!trayPinWin || trayPinWin.isDestroyed() || event.sender !== trayPinWin.webContents) return
    const h = typeof height === 'number' && Number.isFinite(height) ? height : 360
    positionTrayPinTip(trayPinWin, h)
    if (!trayPinWin.isVisible()) {
      trayPinWin.showInactive()
    }
  })

  ipcMain.handle('trayPin:dismiss', (event, dontShow: boolean) => {
    if (!trayPinWin || trayPinWin.isDestroyed() || event.sender !== trayPinWin.webContents) return
    if (dontShow) markTrayPinTipSeen()
    closeTrayPinTip()
  })

  ipcMain.handle('trayPin:openSettings', (event, dontShow: boolean) => {
    if (!trayPinWin || trayPinWin.isDestroyed() || event.sender !== trayPinWin.webContents) return
    if (dontShow) markTrayPinTipSeen()
    void openTaskbarIconSettings({
      resourcesPath: process.resourcesPath,
      appPath: app.getAppPath(),
      mainDir: __dirname,
      openExternal: (uri) => shell.openExternal(uri)
    })
    closeTrayPinTip()
  })
}

export function showTrayPinTip(automatic: boolean): void {
  if (isQuitting() || process.platform !== 'win32') return
  if (trayPinTimer) {
    clearTimeout(trayPinTimer)
    trayPinTimer = null
  }
  trayPinAutomatic = automatic

  if (trayPinWin && !trayPinWin.isDestroyed()) {
    trayPinWin.webContents.send('trayPin:state', buildTrayPinState(automatic))
    if (!trayPinWin.isVisible()) {
      trayPinWin.showInactive()
    }
    return
  }

  const win = new BrowserWindow({
    width: 380,
    height: 360,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      // Its geometry is computed in DIP, so it must not inherit another
      // window's zoom from the shared origin (see the tray window).
      partition: 'aux'
    }
  })

  trayPinWin = win

  const openWebLink = (target: string): void => {
    try {
      const parsed = new URL(target)
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        void shell.openExternal(parsed.toString())
      }
    } catch {
      /* ignore */
    }
  }
  win.webContents.setWindowOpenHandler(({ url }) => {
    openWebLink(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    event.preventDefault()
    openWebLink(url)
  })

  // Same topmost level as the notification toasts: the taskbar must never
  // cover this notice.
  win.setAlwaysOnTop(true, 'screen-saver')
  positionTrayPinTip(win, 360)

  const load =
    is.dev && process.env['ELECTRON_RENDERER_URL']
      ? win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/tray-pin/index.html`)
      : win.loadFile(path.join(__dirname, '../renderer/tray-pin/index.html'))
  load.catch((error) => {
    console.error('[TrayPin] failed to load tray pin tip:', error)
    if (!win.isDestroyed()) win.destroy()
  })

  win.on('closed', () => {
    if (trayPinWin === win) {
      trayPinWin = null
    }
  })
}

export function scheduleTrayPinTip(delayMs = 2000): void {
  if (isQuitting() || process.platform !== 'win32') return
  const settings = db.getSettings()
  // Respect onboarding gating: keep the popup hidden until onboarding finishes
  // so it appears in the user's chosen language and theme without competing.
  if (!settings.onboardingDone || settings.hasSeenTrayPinTip) return

  if (trayPinTimer) {
    clearTimeout(trayPinTimer)
    trayPinTimer = null
  }
  trayPinTimer = setTimeout(() => {
    trayPinTimer = null
    const latest = db.getSettings()
    if (!isQuitting() && latest.onboardingDone && !latest.hasSeenTrayPinTip) {
      showTrayPinTip(true)
    }
  }, delayMs)
}

export function updateTrayPinTipAppearance(
  theme: AppSettings['theme'],
  language: string,
  tint: unknown
): void {
  if (!trayPinWin || trayPinWin.isDestroyed()) return
  trayPinWin.webContents.send('trayPin:state', {
    language: resolveLanguage(language),
    theme: theme || 'dark',
    tint: normalizeTintId(tint),
    automatic: trayPinAutomatic
  } satisfies TrayPinTipState)
}

export function destroyTrayPinTip(): void {
  if (trayPinTimer) {
    clearTimeout(trayPinTimer)
    trayPinTimer = null
  }
  if (trayPinWin && !trayPinWin.isDestroyed()) {
    trayPinWin.destroy()
    trayPinWin = null
  }
}
