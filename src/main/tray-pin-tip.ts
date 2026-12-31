import { BrowserWindow, app, ipcMain, screen, shell } from 'electron'
import path from 'path'
import { is } from '@electron-toolkit/utils'
import * as db from './db'
import { isQuitting } from './quitting'
import { openTaskbarIconSettings } from './taskbar-settings'
import { resolveLanguage } from '../shared/languages'
import { normalizeColorIntensity, normalizeTintId } from '../shared/tints'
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
    colorIntensity: normalizeColorIntensity(settings.colorIntensity),
    automatic
  }
}

// Display anchor of the tray the tip belongs to (its icon bounds), kept while
// the window lives so every resize keeps the same monitor.
let trayPinAnchor: Electron.Rectangle | null = null

function positionTrayPinTip(win: BrowserWindow, height: number): void {
  // The tray lives on the taskbar, so the tip belongs to the display that
  // holds it, not to the display under the pointer (the cursor is often on
  // another monitor) and not always the primary one.
  const display =
    trayPinAnchor && trayPinAnchor.width > 0 && trayPinAnchor.height > 0
      ? screen.getDisplayNearestPoint({
          x: trayPinAnchor.x + Math.round(trayPinAnchor.width / 2),
          y: trayPinAnchor.y + Math.round(trayPinAnchor.height / 2)
        })
      : screen.getPrimaryDisplay()
  const workArea = display.workArea
  const width = 456
  const clampedH = Math.max(240, Math.min(528, Math.round(height)))
  // Keep the card (not the window) 12 px from the side and 8 px above the
  // work area edge: the window carries 44 px of transparent bleed.
  const x = Math.max(workArea.x, workArea.x + workArea.width - width + 32)
  const y = Math.max(workArea.y, workArea.y + workArea.height - clampedH + 36)
  win.setBounds({ x, y, width, height: clampedH })
}

// The 44 px transparent bleed only carries the card shadow. Electron hit-tests
// the whole window, so the bleed would block the tray icons below the card.
// Watch the cursor while the tip is visible: inside the card the tip takes the
// mouse, outside clicks pass through to the windows below.
const PIN_TIP_BLEED = 44
let pinTipHoverTimer: ReturnType<typeof setInterval> | null = null
let pinTipInteractive = false

function stopPinTipHoverWatch(): void {
  if (pinTipHoverTimer) {
    clearInterval(pinTipHoverTimer)
    pinTipHoverTimer = null
  }
  pinTipInteractive = false
}

function updatePinTipHover(): void {
  const win = trayPinWin
  if (!win || win.isDestroyed() || !win.isVisible()) return
  const b = win.getBounds()
  const p = screen.getCursorScreenPoint()
  const inside =
    p.x >= b.x + PIN_TIP_BLEED &&
    p.x <= b.x + b.width - PIN_TIP_BLEED &&
    p.y >= b.y + PIN_TIP_BLEED &&
    p.y <= b.y + b.height - PIN_TIP_BLEED
  if (inside === pinTipInteractive) return
  pinTipInteractive = inside
  win.setIgnoreMouseEvents(!inside, { forward: true })
}

function startPinTipHoverWatch(win: BrowserWindow | null): void {
  const target = win || trayPinWin
  if (!target || target.isDestroyed()) return
  pinTipInteractive = false
  target.setIgnoreMouseEvents(true, { forward: true })
  if (!pinTipHoverTimer) pinTipHoverTimer = setInterval(updatePinTipHover, 60)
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
      startPinTipHoverWatch(trayPinWin)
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

export function showTrayPinTip(automatic: boolean, anchor?: Electron.Rectangle): void {
  if (isQuitting() || process.platform !== 'win32') return
  if (trayPinTimer) {
    clearTimeout(trayPinTimer)
    trayPinTimer = null
  }
  trayPinAutomatic = automatic
  trayPinAnchor = anchor && anchor.width > 0 && anchor.height > 0 ? anchor : null

  if (trayPinWin && !trayPinWin.isDestroyed()) {
    trayPinWin.webContents.send('trayPin:state', buildTrayPinState(automatic))
    positionTrayPinTip(trayPinWin, trayPinWin.getBounds().height)
    if (!trayPinWin.isVisible()) {
      startPinTipHoverWatch(trayPinWin)
      trayPinWin.showInactive()
    }
    return
  }

  const win = new BrowserWindow({
    width: 456,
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
      sandbox: true,
      webSecurity: true,
      // Its geometry is computed in DIP, so it must not inherit another
      // window's zoom from the shared origin (see the tray window).
      partition: 'aux'
    }
  })

  trayPinWin = win
  win.setIgnoreMouseEvents(true, { forward: true })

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
      stopPinTipHoverWatch()
      trayPinWin = null
    }
  })
}

export function scheduleTrayPinTip(delayMs = 2000, anchor?: Electron.Rectangle): void {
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
      showTrayPinTip(true, anchor)
    }
  }, delayMs)
}

export function updateTrayPinTipAppearance(
  theme: AppSettings['theme'],
  language: string,
  tint: unknown,
  intensity: unknown
): void {
  if (!trayPinWin || trayPinWin.isDestroyed()) return
  trayPinWin.webContents.send('trayPin:state', {
    language: resolveLanguage(language),
    theme: theme || 'dark',
    tint: normalizeTintId(tint),
    colorIntensity: normalizeColorIntensity(intensity),
    automatic: trayPinAutomatic
  } satisfies TrayPinTipState)
}

export function destroyTrayPinTip(): void {
  stopPinTipHoverWatch()
  if (trayPinTimer) {
    clearTimeout(trayPinTimer)
    trayPinTimer = null
  }
  if (trayPinWin && !trayPinWin.isDestroyed()) {
    trayPinWin.destroy()
    trayPinWin = null
  }
}
