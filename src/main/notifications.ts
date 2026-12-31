import { BrowserWindow, screen, ipcMain, shell, app, powerMonitor } from 'electron'
import type { Display } from 'electron'
import path from 'path'
import url from 'url'
import fs from 'fs'
import { exec } from 'child_process'
import { is } from '@electron-toolkit/utils'
import * as db from './db'
import { restoreMainWindow, getMainWindow } from './index'
import { getTranslations } from '../shared/translations'
import { resolveLanguage } from '../shared/languages'
import { normalizeColorIntensity, normalizeTintId } from '../shared/tints'
import { safeFetch } from './safe-fetch'
import {
  computeNotifierWindowSize,
  maxNotifierBounds,
  notificationScaleToZoomFactor
} from '../shared/notification-size'
import { getReceivedAt } from '../shared/notification-time'
import type {
  NotificationDisplayMode,
  NotificationHistoryItem,
  NotificationSettings
} from './types'
import { setTrayActivity, rebuildTrayMenu } from './tray'

let notifierWindow: BrowserWindow | null = null
const displayStack: NotificationHistoryItem[] = []
let hideTimer: ReturnType<typeof setTimeout> | null = null
let settings: NotificationSettings
let activePopupSettings: NotificationSettings | null = null
let lastSoundTime = 0
let isHovering = false

// Pixel height of each notification card (content + gap)
const CARD_BASE_H = 165
const THUMB_H = 105 // 100px img + gap
const CARD_GAP = 6
const CLEAR_BAR_H = 34
const WIN_PAD = 16
// Safety cap for transient notification queues and popup rendering. The full
// history is still persisted according to the configured history limit.
const HARD_CAP = 100
const QUEUE_CAP = 500
const RENDERER_BATCH_CAP = HARD_CAP
const CARD_COMPACT_H = 114

function applyZoomFactor(win: BrowserWindow, zoom: number): void {
  if (win.isDestroyed()) return
  try {
    if (Math.abs(win.webContents.getZoomFactor() - zoom) > 0.001) {
      win.webContents.setZoomFactor(zoom)
    }
  } catch {
    /* ignore */
  }
}

export function initNotifier(s: NotificationSettings): void {
  settings = s
  if (!notifierPowerEventsRegistered) {
    notifierPowerEventsRegistered = true
    powerMonitor.on('suspend', handleNotifierSuspend)
    powerMonitor.on('resume', handleNotifierResume)
  }
  try {
    if (settings.displayId !== -1 && settings.displayBounds) {
      const displays = screen.getAllDisplays()
      const saved = settings.displayBounds
      const matched = displays.find(
        (d) =>
          d.bounds.x === saved.x &&
          d.bounds.y === saved.y &&
          d.bounds.width === saved.width &&
          d.bounds.height === saved.height
      )
      if (matched && matched.id !== settings.displayId) {
        console.log(
          `[Notifier] Startup auto-align: updating displayId from ${settings.displayId} to ${matched.id}`
        )
        settings.displayId = matched.id
        db.saveSettings({
          ...db.getSettings(),
          notifications: settings
        })
      }
    }
  } catch (err) {
    console.error('[Notifier] Failed to auto-align display ID on startup:', err)
  }
  // Preload the hidden notifier so the first preview/toast isn't waiting on Chromium.
  ensureWindow()
  resolveDefaultSound()
}
export function updateNotifierSettings(s: NotificationSettings): void {
  const prevFilters = new Set(settings?.feedFilters ?? [])
  settings = s
  activePopupSettings = s
  const newlyMuted = (s.feedFilters ?? []).filter((id) => id && !prevFilters.has(id))
  for (const id of newlyMuted) {
    removeFeedFromQueues(id)
  }
  if (
    notifierWindow &&
    !notifierWindow.isDestroyed() &&
    notifierWindow.isVisible() &&
    displayStack.length > 0
  ) {
    applyPositionToWindow(notifierWindow, displayStack.length, settings)
    notifierWindow.webContents.send(
      'notifier:stack',
      displayStack,
      settings,
      db.getSettings().language || 'en',
      db.getUnseenNotificationCount(),
      resolveDisplayMode(settings, displayStack.length),
      db.getSettings().theme || 'dark',
      db.getSettings().tint,
      db.getSettings().colorIntensity
    )
  }
}

export function updateNotifierTheme(theme: string, tint?: unknown, intensity?: unknown): void {
  if (!notifierWindow || notifierWindow.isDestroyed()) return
  const resolvedTheme = theme === 'grayscale' || theme === 'light' ? theme : 'dark'
  notifierWindow.webContents.send('notifier:theme', {
    theme: resolvedTheme,
    tint: normalizeTintId(tint),
    colorIntensity: normalizeColorIntensity(intensity)
  })
}

function resolveDisplay(s: NotificationSettings): Display {
  const displays = screen.getAllDisplays()
  const primaryDisplay = screen.getPrimaryDisplay()

  let display: Display | null = null

  // 0. Active monitor mode: displayId === -1 places notifications on monitor where mouse cursor is
  if (s.displayId === -1) {
    try {
      const cursorPt = screen.getCursorScreenPoint()
      display = screen.getDisplayNearestPoint(cursorPt)
    } catch (err) {
      console.warn('[Notifier] Failed to get active display from cursor point:', err)
    }
  }

  // 1. Try to match by saved bounds first (most stable across reboots/hotplugs)
  if (!display && s.displayBounds) {
    const saved = s.displayBounds
    display =
      displays.find(
        (d) =>
          d.bounds.x === saved.x &&
          d.bounds.y === saved.y &&
          d.bounds.width === saved.width &&
          d.bounds.height === saved.height
      ) ?? null
    if (display) {
      // Auto-align setting if ID changed mid-run
      if (display.id !== s.displayId) {
        console.log(
          `[Notifier] Display ID changed mid-run from ${s.displayId} to ${display.id}, updating settings`
        )
        s.displayId = display.id
        db.saveSettings({
          ...db.getSettings(),
          notifications: s
        })
      }
    }
  }

  // 2. Fallback to ID
  if (!display) {
    display = displays.find((d) => d.id === s.displayId) ?? null
  }

  // 3. Fallback to primary display
  if (!display) {
    console.warn(`[Notifier] Display ${s.displayId} not found, falling back to primary`)
    display = primaryDisplay
  }

  return display
}

function maxNotifierHeight(s: NotificationSettings): number {
  const { workArea: wa } = resolveDisplay(s)
  return maxNotifierBounds(wa, s.marginX, s.marginY, s.maxHeight).maxWinH
}

function resolveDisplayMode(s: NotificationSettings, _cardCount?: number): NotificationDisplayMode {
  if (s.displayMode === 'compact' || s.displayMode === 'detailed') return s.displayMode

  // In automatic mode: use detailed presentation if the popup height limit
  // can comfortably fit at least one full detailed card with image (~320px at 100%).
  // Scale the threshold by popupScale so zoomed popups on smaller displays fall back cleanly.
  const minDetailedCssH = CARD_BASE_H + (s.showThumbnails ? THUMB_H : 0) + WIN_PAD + CLEAR_BAR_H
  const zoom = notificationScaleToZoomFactor(s.popupScale)
  return maxNotifierHeight(s) < Math.ceil(minDetailedCssH * zoom) ? 'compact' : 'detailed'
}

function estimatedWindowHeight(
  cardCount: number,
  s: NotificationSettings,
  mode: NotificationDisplayMode
): number {
  const maxStack = Math.max(1, Number(s.maxStack) || 2)
  const visibleCards = Math.min(Math.max(1, cardCount), maxStack)
  const gaps = Math.max(0, visibleCards - 1) * CARD_GAP
  const visible = displayStack.slice(0, visibleCards)
  const thumbCount =
    mode === 'detailed' && s.showThumbnails ? visible.filter((n) => n.thumbnail).length : 0
  const cardHeight = mode === 'compact' ? CARD_COMPACT_H : CARD_BASE_H
  const peekH = cardCount > maxStack ? 44 : 0

  return visibleCards * cardHeight + thumbCount * THUMB_H + gaps + WIN_PAD + CLEAR_BAR_H + peekH
}

/**
 * Calculate (x, y) for the notifier window given EXPLICIT width+height.
 * Never reads win.getBounds() — avoids Windows timing lag after setSize().
 */
function calcPosition(
  winW: number,
  winH: number,
  s: NotificationSettings
): { x: number; y: number } {
  const { workArea: wa } = resolveDisplay(s)

  const mx = Math.round(s.marginX)
  const isBottom = (s.position || '').startsWith('bottom')
  // Bottom toasts sit above a leftover window pad; keep them a bit closer to
  // the work-area edge (left/right taskbars don't eat vertical space).
  const my = Math.round(isBottom ? Math.max(4, (s.marginY || 16) - 8) : s.marginY)

  const map: Record<string, { x: number; y: number }> = {
    'top-left': { x: wa.x + mx, y: wa.y + my },
    'top-center': { x: wa.x + Math.round((wa.width - winW) / 2), y: wa.y + my },
    'top-right': { x: wa.x + wa.width - winW - mx, y: wa.y + my },
    'bottom-left': { x: wa.x + mx, y: wa.y + wa.height - winH - my },
    'bottom-center': {
      x: wa.x + Math.round((wa.width - winW) / 2),
      y: wa.y + wa.height - winH - my
    },
    'bottom-right': { x: wa.x + wa.width - winW - mx, y: wa.y + wa.height - winH - my }
  }

  const p = map[s.position] ?? map['bottom-right']
  const minX = wa.x + mx
  const maxX = Math.max(minX, wa.x + wa.width - winW - mx)
  const minY = wa.y + my
  const maxY = Math.max(minY, wa.y + wa.height - winH - my)
  return {
    x: Math.min(maxX, Math.max(minX, Math.round(p.x))),
    y: Math.min(maxY, Math.max(minY, Math.round(p.y)))
  }
}

/** Resize and scale window to fit N cards without exceeding the selected display. */
function applyPositionToWindow(
  win: BrowserWindow,
  cardCount: number,
  s: NotificationSettings
): void {
  activePopupSettings = s
  const mode = resolveDisplayMode(s, cardCount)
  const desiredCssHeight = estimatedWindowHeight(cardCount, s, mode)
  const { workArea: wa } = resolveDisplay(s)
  const { winW, winH, zoom } = computeNotifierWindowSize({
    workArea: wa,
    marginX: s.marginX,
    marginY: s.marginY,
    maxHeight: s.maxHeight,
    popupScale: s.popupScale,
    popupWidth: s.popupWidth,
    desiredCssHeight
  })
  applyZoomFactor(win, zoom)

  const { x, y } = calcPosition(winW, winH, s)
  const bounds = { x, y, width: winW, height: winH }
  // Atomic update of position and size to avoid Windows-specific lag/flicker
  win.setBounds(bounds, false)
  if (process.platform === 'win32') {
    // Transparent frameless windows often ignore the first setBounds Y on Windows
    // (they keep the default centered origin). Stamp position again.
    win.setPosition(x, y, false)
  }
}

function reassertNotifierPosition(
  win: BrowserWindow,
  cardCount: number,
  s: NotificationSettings
): void {
  if (win.isDestroyed()) return
  applyPositionToWindow(win, cardCount, s)
  if (process.platform !== 'win32') return
  setImmediate(() => {
    if (!win.isDestroyed()) applyPositionToWindow(win, cardCount, s)
  })
}

let notifierReady: Promise<void> | null = null
let notifierWasVisibleBeforeSuspend = false
let notifierResumeTimer: ReturnType<typeof setTimeout> | null = null
let notifierPowerEventsRegistered = false

function handleNotifierSuspend(): void {
  const win = notifierWindow
  if (!win || win.isDestroyed() || !win.isVisible() || displayStack.length === 0) return

  notifierWasVisibleBeforeSuspend = true
  isHovering = false
  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = null
  }

  try {
    win.setIgnoreMouseEvents(true, { forward: true })
  } catch {
    /* ignore */
  }
  win.hide()
}

function handleNotifierResume(): void {
  if (!notifierWasVisibleBeforeSuspend) return
  notifierWasVisibleBeforeSuspend = false

  if (notifierResumeTimer) clearTimeout(notifierResumeTimer)
  notifierResumeTimer = setTimeout(() => {
    notifierResumeTimer = null
    const win = notifierWindow
    if (!win || win.isDestroyed() || displayStack.length === 0) return

    // Windows can lose the alpha channel of transparent HWNDs across sleep.
    // Reassert transparency, then show the retained stack after it has repainted.
    try {
      win.setBackgroundColor('#00000000')
      win.setOpacity(0)
    } catch {
      /* ignore */
    }

    void pushToWindow(settings).finally(() => {
      if (!win.isDestroyed()) {
        try {
          win.setOpacity(1)
        } catch {
          /* ignore */
        }
      }
    })
  }, 500)
}

function createNotifierWindow(s: NotificationSettings): BrowserWindow {
  const { workArea: wa } = resolveDisplay(s)
  const { winW: initW, winH: initH } = computeNotifierWindowSize({
    workArea: wa,
    marginX: s.marginX,
    marginY: s.marginY,
    maxHeight: s.maxHeight,
    popupScale: s.popupScale,
    popupWidth: s.popupWidth,
    desiredCssHeight: CARD_BASE_H + CLEAR_BAR_H + WIN_PAD
  })
  const { x, y } = calcPosition(initW, initH, s)
  const win = new BrowserWindow({
    x,
    y,
    width: initW,
    height: initH,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    paintWhenInitiallyHidden: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      backgroundThrottling: false,
      // The popup scales its content with a zoom factor. Chromium shares zoom
      // per origin and session, so without its own session the notification
      // size setting would also scale the tray menu, the pin tip and the main
      // window (all served from the same origin).
      partition: 'notifier'
    }
  })

  // The notifier shows remote feed content, so it is the window where the
  // web lockdown matters most: it never navigates and never opens windows
  // (links leave through IPC), and its preload only bridges IPC, so it runs
  // sandboxed with web security on.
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

  // Initially ignore mouse events while hidden to prevent any transparent
  // hit-testing interference during startup or between notification batches.
  win.setIgnoreMouseEvents(true, { forward: true })
  win.webContents.setBackgroundThrottling(false)

  notifierReady = new Promise<void>((resolve) => {
    win.webContents.once('did-finish-load', () => {
      const targetZoom = notificationScaleToZoomFactor((activePopupSettings ?? s).popupScale)
      applyZoomFactor(win, targetZoom)
      resolve()
    })
  })

  const load =
    is.dev && process.env['ELECTRON_RENDERER_URL']
      ? win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/notifier/index.html`)
      : win.loadFile(path.join(__dirname, '../renderer/notifier/index.html'))
  load.catch((error) => {
    console.error('[Recovery] the notifier window failed to load:', error)
  })

  win.on('closed', () => {
    notifierWindow = null
    notifierReady = null
  })
  return win
}

function waitUntilReady(win: BrowserWindow): Promise<void> {
  if (win.isDestroyed() || !win.webContents.isLoading()) return Promise.resolve()
  return Promise.race([
    notifierReady ??
      new Promise<void>((resolve) => {
        win.webContents.once('did-finish-load', () => resolve())
      }),
    new Promise<void>((resolve) => setTimeout(resolve, 1500))
  ])
}

function ensureWindow(): BrowserWindow {
  if (!notifierWindow || notifierWindow.isDestroyed()) {
    notifierWindow = createNotifierWindow(settings)
  }
  return notifierWindow
}

export function isNotifierWindowOpen(): boolean {
  return Boolean(
    notifierWindow &&
    !notifierWindow.isDestroyed() &&
    notifierWindow.isVisible() &&
    displayStack.length > 0
  )
}

let pendingBatchTimer: ReturnType<typeof setTimeout> | null = null

export function hideNotifierWindow(): void {
  if (notifierWindow && !notifierWindow.isDestroyed()) {
    try {
      notifierWindow.setIgnoreMouseEvents(true, { forward: true })
    } catch {
      /* ignore */
    }
    notifierWindow.hide()
    try {
      notifierWindow.webContents.send('notifier:clear')
    } catch {
      /* ignore */
    }
  }
  displayStack.length = 0
  activePopupSettings = null
  isHovering = false
  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = null
  }

  // If a batch arrived while the window was open and polling is complete,
  // schedule a clean presentation now that the window is closed.
  if (pendingBatchTimer) {
    clearTimeout(pendingBatchTimer)
    pendingBatchTimer = null
  }
  if (incomingBatchQueue.length > 0 && !isBatchBlockedByPolling) {
    pendingBatchTimer = setTimeout(() => {
      pendingBatchTimer = null
      void flushBatch()
    }, 400)
  }
}

/** Push current stack to the notifier window, size & position it, show if hidden. */
let isPushing = false
async function pushToWindow(s: NotificationSettings = settings): Promise<boolean> {
  if (displayStack.length === 0) return false
  if (isPushing) return false // Avoid re-entry if multiple notifications arrive fast

  isPushing = true
  try {
    const win = ensureWindow()
    await waitUntilReady(win)

    if (win.isDestroyed()) return false

    console.log(`[Notifier] Pushing stack (size: ${displayStack.length}) to window`)

    // 1. Resize + reposition with EXPLICIT sizes
    applyPositionToWindow(win, displayStack.length, s)

    // 2. Send stack to renderer
    win.webContents.send(
      'notifier:stack',
      displayStack,
      s,
      db.getSettings().language || 'en',
      db.getUnseenNotificationCount(),
      resolveDisplayMode(s, displayStack.length),
      db.getSettings().theme || 'dark',
      db.getSettings().tint,
      db.getSettings().colorIntensity
    )

    // 3. Re-apply alwaysOnTop to ensure window stays in foreground
    //    (Windows can demote z-order after repeated hide/show cycles)
    win.setAlwaysOnTop(true, 'screen-saver')

    // Allow pointer interaction with visible cards
    win.setIgnoreMouseEvents(false)

    // 4. Show — then stamp position again. showInactive() can recenter
    //    transparent windows on Windows.
    if (!win.isVisible()) {
      console.log('[Notifier] Showing window (showInactive)')
      win.showInactive()
    }
    reassertNotifierPosition(win, displayStack.length, s)

    // Wait until the renderer has had two paint frames after receiving the
    // stack, keeping the notification sound synchronized with the visible card.
    // Use bounded race so an inactive, occluded or startup-throttled Chromium window
    // cannot hang the notification loop indefinitely.
    let painted = true
    try {
      await Promise.race([
        win.webContents.executeJavaScript(
          'new Promise(resolve => { let done = false; const f = () => { if (!done) { done = true; resolve(true) } }; requestAnimationFrame(() => requestAnimationFrame(f)); setTimeout(f, 300); })'
        ),
        new Promise((resolve) => setTimeout(resolve, 400))
      ])
    } catch (err) {
      painted = false
      console.error('[Notifier] Failed waiting for notification paint:', err)
    }

    // 5. Auto-hide
    if (hideTimer) clearTimeout(hideTimer)
    if (!isHovering) {
      hideTimer = setTimeout(() => {
        hideNotifierWindow()
      }, s.duration + 500)
    }
    return painted
  } finally {
    isPushing = false
  }
}

let cachedDefaultSound: string | null | undefined

function resolveDefaultSound(): string | null {
  if (cachedDefaultSound !== undefined) return cachedDefaultSound
  const candidates = [
    path.join(process.resourcesPath, 'app.asar.unpacked', 'resources', 'CyberFeeds.mp3'),
    path.join(app.getAppPath(), 'resources', 'CyberFeeds.mp3'),
    'C:\\CyberGems\\CyberFeeds\\CyberFeeds.mp3'
  ]
  cachedDefaultSound = candidates.find((p) => fs.existsSync(p)) ?? null
  return cachedDefaultSound
}

function playNotificationSound(s: NotificationSettings): void {
  if (s.soundEnabled === false) {
    console.log('[Notifier] Sound is disabled')
    return
  }

  const playPath = s.soundFile || resolveDefaultSound()

  if (playPath) {
    console.log(`[Notifier] Playing sound: ${playPath}`)
    try {
      const win = ensureWindow()
      const encoded = url.pathToFileURL(playPath).toString()
      win.webContents
        .executeJavaScript(
          `(function(){ 
          var a = new Audio('${encoded}'); 
          a.volume = 0.7; 
          a.play().catch(function(e){ console.error('Sound play failed:', e); }); 
        })()`
        )
        .catch((err) => console.error('[Notifier] JS execution failed:', err))
    } catch (err) {
      console.error('[Notifier] Error playing sound:', err)
    }
  } else {
    console.log('[Notifier] Playing system beep')
    shell.beep()
  }
}

const scriptPath = path.join(app.getPath('userData'), 'detect-fullscreen.ps1')
const queuedNotifications: NotificationHistoryItem[] = []
let queueCheckInterval: ReturnType<typeof setInterval> | null = null

function ensureScriptFile(): void {
  const scriptContent = `Add-Type -AssemblyName System.Windows.Forms
$code = @"
using System;
using System.Runtime.InteropServices;
public class Win32 {
    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
    [DllImport("user32.dll")]
    public static extern IntPtr GetShellWindow();
    [DllImport("user32.dll")]
    public static extern int GetWindowLong(IntPtr hWnd, int nIndex);
    public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
}
"@
Add-Type -TypeDefinition $code -ErrorAction SilentlyContinue
$fg = [Win32]::GetForegroundWindow()
$shell = [Win32]::GetShellWindow()
if ($fg -ne [IntPtr]::Zero -and $fg -ne $shell) {
    $rect = New-Object Win32+RECT
    if ([Win32]::GetWindowRect($fg, [ref]$rect)) {
        $width = $rect.Right - $rect.Left
        $height = $rect.Bottom - $rect.Top
        $screen = [System.Windows.Forms.Screen]::FromHandle($fg)
        if ($width -ge $screen.Bounds.Width -and $height -ge $screen.Bounds.Height) {
            $style = [Win32]::GetWindowLong($fg, -16)
            if (($style -band 0x00C00000) -eq 0) {
                Write-Output "true"
                exit
            }
        }
    }
}
Write-Output "false"
`
  try {
    fs.writeFileSync(scriptPath, scriptContent, 'utf-8')
  } catch (err) {
    console.error('[Notifier] Failed to write fullscreen detection script:', err)
  }
}

function isAnyAppFullscreen(): Promise<boolean> {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      resolve(false)
      return
    }
    ensureScriptFile()
    exec(`powershell -NoProfile -ExecutionPolicy Bypass -File "${scriptPath}"`, (err, stdout) => {
      if (err) {
        console.error('[Notifier] Fullscreen check error:', err)
        resolve(false)
        return
      }
      resolve(stdout.trim().toLowerCase() === 'true')
    })
  })
}

const incomingBatchQueue: NotificationHistoryItem[] = []
let batchTimer: ReturnType<typeof setTimeout> | null = null
let batchStartTime = 0
let currentBatchId = 0
const BATCH_DEBOUNCE_MS = 1200
const BATCH_MAX_WAIT_MS = 3000

let isBatchBlockedByPolling = false
let pollSettleTimer: ReturnType<typeof setTimeout> | null = null

export function setPollingBatchHold(hold: boolean): void {
  isBatchBlockedByPolling = hold
  if (pollSettleTimer) {
    clearTimeout(pollSettleTimer)
    pollSettleTimer = null
  }
  if (!hold) {
    // When a poll cycle completes, give all feed results and database operations
    // a brief settling window (1200ms) so that every single feed from that cycle
    // is safely gathered into one single consolidated batch.
    pollSettleTimer = setTimeout(() => {
      pollSettleTimer = null
      if (incomingBatchQueue.length > 0) {
        if (batchTimer) {
          clearTimeout(batchTimer)
          batchTimer = null
        }
        if (isNotifierWindowOpen()) {
          console.log(
            `[Notifier] Polling finished with ${incomingBatchQueue.length} queued notification(s), holding until notification window closes.`
          )
          return
        }
        void flushBatch()
      } else {
        setTrayActivity('batch', false)
      }
    }, 1200)
  }
}

export function cancelPendingBatch(): void {
  currentBatchId++
  incomingBatchQueue.length = 0
  if (pollSettleTimer) {
    clearTimeout(pollSettleTimer)
    pollSettleTimer = null
  }
  if (batchTimer) {
    clearTimeout(batchTimer)
    batchTimer = null
  }
  if (pendingBatchTimer) {
    clearTimeout(pendingBatchTimer)
    pendingBatchTimer = null
  }
  batchStartTime = 0
  setTrayActivity('batch', false)
}

function persistNotifierSettings(next: NotificationSettings): void {
  settings = next
  db.saveSettings({ ...db.getSettings(), notifications: settings })
  const mainWin = getMainWindow()
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send('settings:changed', db.getSettings())
  }
}

function removeFeedFromQueues(feedId: string): void {
  if (!feedId) return
  const drop = (arr: NotificationHistoryItem[]): void => {
    for (let i = arr.length - 1; i >= 0; i--) {
      if (arr[i].feedId === feedId) arr.splice(i, 1)
    }
  }
  drop(displayStack)
  drop(incomingBatchQueue)
  drop(queuedNotifications)

  if (incomingBatchQueue.length === 0) {
    if (batchTimer) {
      clearTimeout(batchTimer)
      batchTimer = null
    }
    if (pollSettleTimer) {
      clearTimeout(pollSettleTimer)
      pollSettleTimer = null
    }
    batchStartTime = 0
    if (displayStack.length === 0) setTrayActivity('batch', false)
  }

  if (displayStack.length === 0) {
    hideNotifierWindow()
  } else {
    void pushToWindow()
  }
}

/** Persist mute and drop any pending/visible cards for this feed. */
export function muteFeed(feedId: string): void {
  if (!feedId) return
  if (!(settings.feedFilters ?? []).includes(feedId)) {
    persistNotifierSettings({ ...settings, feedFilters: [...(settings.feedFilters ?? []), feedId] })
  }
  removeFeedFromQueues(feedId)
}

/** Drop a deleted feed id from the mute list. */
export function pruneFeedFilter(feedId: string): void {
  if (!feedId || !(settings.feedFilters ?? []).includes(feedId)) return
  persistNotifierSettings({
    ...settings,
    feedFilters: (settings.feedFilters ?? []).filter((id) => id !== feedId)
  })
}

let isFlushing = false

async function flushBatch(): Promise<void> {
  // If a full scan/poll cycle is currently active, hold until completion
  if (isBatchBlockedByPolling) {
    return
  }

  // Never update live if the notifier window is currently open and visible to the user
  if (isNotifierWindowOpen()) {
    console.log(
      '[Notifier] Notifier window is currently open, holding batch flush until it closes.'
    )
    return
  }

  if (incomingBatchQueue.length === 0) {
    setTrayActivity('batch', false)
    return
  }

  if (isFlushing) {
    return
  }
  isFlushing = true

  try {
    // Check fullscreen once right before popping up the notification window
    if (settings.disableOnFullscreen) {
      const isFullscreen = await isAnyAppFullscreen()
      if (isFullscreen) {
        const forPopup = incomingBatchQueue.slice(-HARD_CAP)
        console.log(
          `[Notifier] Suppressing popup: full screen detected. Queuing ${forPopup.length} notification(s)`
        )
        queuedNotifications.push(...forPopup)
        if (queuedNotifications.length > HARD_CAP) {
          queuedNotifications.splice(0, queuedNotifications.length - HARD_CAP)
        }
        incomingBatchQueue.length = 0
        startQueueChecker()
        return
      }
    }

    const fullBatch = [...incomingBatchQueue]
    incomingBatchQueue.length = 0
    batchStartTime = 0
    const thisBatchId = ++currentBatchId

    // Sort by receipt timestamp descending so that the popup presents
    // the absolute newest received notifications first (matching card UI timestamps and DB order),
    // with publication date as tiebreaker.
    fullBatch.sort(
      (a, b) => getReceivedAt(b) - getReceivedAt(a) || (b.createdAt || 0) - (a.createdAt || 0)
    )

    // Cap to at most HARD_CAP items for the notifier window popup (taking newest first)
    const batch = fullBatch.slice(0, HARD_CAP)

    console.log(
      `[Notifier] Preparing batch of ${batch.length} notification(s) (queue had ${fullBatch.length})...`
    )

    // Only preload thumbnails for the top items that can actually be visible (max 10),
    // and limit concurrency to at most 3 with a short timeout to prevent network saturation and 100% CPU.
    const MAX_PRELOAD_CARDS = 10
    const itemsToPreload = batch.slice(0, MAX_PRELOAD_CARDS)

    const preloadMap = new Map<string, string>()
    if (settings.showThumbnails) {
      const candidates = itemsToPreload.filter(
        (item) => item.thumbnail && /^https?:\/\//i.test(item.thumbnail)
      )
      // Concurrency pool of 3
      const pool: Promise<void>[] = []
      for (const item of candidates) {
        const p: Promise<void> = (async () => {
          const dataUrl = await preloadImageDataUrl(item.thumbnail!, 2500)
          if (dataUrl) preloadMap.set(item.id, dataUrl)
        })().finally(() => {
          const idx = pool.indexOf(p)
          if (idx !== -1) pool.splice(idx, 1)
        })
        pool.push(p)
        if (pool.length >= 3) {
          await Promise.race(pool)
        }
      }
      await Promise.all(pool)
    }

    // If the batch was cancelled while preloading (e.g. user dismissed all / snoozed)
    if (thisBatchId !== currentBatchId) {
      console.log(`[Notifier] Batch ${thisBatchId} was cancelled during preparation, skipping push`)
      return
    }

    // If polling started or the window was opened while preloading was running
    if (isBatchBlockedByPolling || isNotifierWindowOpen()) {
      console.log(
        `[Notifier] Batch ${thisBatchId} hold asserted during preparation, returning items to queue`
      )
      incomingBatchQueue.unshift(...batch)
      return
    }

    const processed = batch.map((item) => {
      const dataUrl = preloadMap.get(item.id)
      return dataUrl ? { ...item, thumbnail: dataUrl } : { ...item }
    })

    const allowed = processed.filter(
      (item) => !(settings.feedFilters ?? []).includes(item.feedId || '')
    )
    if (allowed.length === 0) return

    // Cleanly replace displayStack with the new batch (never append onto stale items)
    displayStack.length = 0
    displayStack.push(...allowed)

    const displayed = await pushToWindow()
    if (displayed && thisBatchId === currentBatchId && Date.now() - lastSoundTime > 60_000) {
      playNotificationSound(settings)
      lastSoundTime = Date.now()
    }
  } finally {
    isFlushing = false
    setTrayActivity('batch', false)
  }
}

function queueForBatch(item: NotificationHistoryItem): void {
  incomingBatchQueue.push(item)
  if (incomingBatchQueue.length > QUEUE_CAP) {
    incomingBatchQueue.splice(0, incomingBatchQueue.length - QUEUE_CAP)
  }
  setTrayActivity('batch', true)

  // 1. When a scan/poll cycle is in progress, hold the batch until the cycle finishes
  if (isBatchBlockedByPolling) {
    return
  }

  // 2. When the notifier window is currently open, hold the batch until the window closes
  if (isNotifierWindowOpen()) {
    return
  }

  if (!batchStartTime) {
    batchStartTime = Date.now()
  }
  const elapsed = Date.now() - batchStartTime
  const delay = Math.min(BATCH_DEBOUNCE_MS, Math.max(200, BATCH_MAX_WAIT_MS - elapsed))

  if (batchTimer) clearTimeout(batchTimer)
  batchTimer = setTimeout(() => {
    batchTimer = null
    void flushBatch()
  }, delay)
}

function startQueueChecker(): void {
  if (queueCheckInterval) return

  queueCheckInterval = setInterval(async () => {
    if (queuedNotifications.length === 0) {
      stopQueueChecker()
      return
    }

    const isFullscreen = await isAnyAppFullscreen()
    if (!isFullscreen) {
      console.log(
        `[Notifier] Screen no longer in fullscreen. Flushing ${queuedNotifications.length} queued notifications.`
      )
      const itemsToPresent = [...queuedNotifications]
      queuedNotifications.length = 0
      stopQueueChecker()

      for (const item of itemsToPresent) {
        if (!(settings.feedFilters ?? []).includes(item.feedId || '')) {
          queueForBatch(item)
        }
      }
    }
  }, 10_000)
}

function stopQueueChecker(): void {
  if (queueCheckInterval) {
    clearInterval(queueCheckInterval)
    queueCheckInterval = null
  }
}

export function showNotificationsBatch(items: NotificationHistoryItem[]): void {
  if (!settings.enabled || items.length === 0) return

  const allowedFeedFilters = settings.feedFilters ?? []
  const keywordFilters = (settings.keywordFilters ?? []).map((k) => k.toLowerCase())

  const allowed = items.filter((item) => {
    if (allowedFeedFilters.includes(item.feedId || '')) return false
    if (keywordFilters.length > 0) {
      const combined = `${item.title} ${item.body}`.toLowerCase()
      if (keywordFilters.some((kw) => combined.includes(kw))) return false
    }
    return true
  })

  if (allowed.length === 0) return

  // 1. History and main-window badge: insert in a single transaction
  db.addNotificationHistoryBatch(allowed)
  rebuildTrayMenu()

  // If snoozed, suppress visual popups and audio alerts, while keeping entries in history and deduplication
  if (settings.snoozedUntil && Date.now() < settings.snoozedUntil) {
    console.log(
      '[Notifier] Notifications popup suppressed: snoozed until',
      new Date(settings.snoozedUntil).toISOString()
    )
    return
  }

  // 2. Notify renderer window efficiently via a bounded batch. Keep the full
  // count for the unseen badge, while limiting transient renderer memory.
  const rendererItems = allowed.slice(-RENDERER_BATCH_CAP)
  if (rendererItems.length < allowed.length) {
    console.warn(
      `[Notifier] Renderer batch capped at ${RENDERER_BATCH_CAP} item(s); ${allowed.length - rendererItems.length} item(s) remain in history only.`
    )
  }
  const mainWin = getMainWindow()
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send('notifications:batch', {
      items: rendererItems,
      totalCount: allowed.length
    })
    // Send individual notifications:new for up to 5 items to avoid IPC flooding
    for (const item of rendererItems.slice(0, 5)) {
      mainWin.webContents.send('notifications:new', item)
    }
  }

  // 3. Queue for popup batch synchronously without async delay
  const forPopup = allowed.slice(-HARD_CAP)
  for (const item of forPopup) {
    queueForBatch(item)
  }
}

export function showNotification(item: NotificationHistoryItem): void {
  showNotificationsBatch([item])
}

/**
 * Fetch a remote image and return it as a base64 data URL so the renderer can
 * paint it with no network round-trip. Returns null on any failure/timeout or
 * if the source isn't a remote http(s) image.
 */
async function preloadImageDataUrl(src: string, timeoutMs = 4000): Promise<string | null> {
  if (!/^https?:\/\//i.test(src)) return null // already data:/relative — nothing to preload
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await safeFetch(src, { signal: controller.signal }, { maxBytes: 8 * 1024 * 1024 })
    if (!res.ok) return null
    const type = res.headers.get('content-type') || 'image/jpeg'
    if (!type.startsWith('image/')) return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length === 0 || buf.length > 8 * 1024 * 1024) return null // skip empty/oversized
    return `data:${type};base64,${buf.toString('base64')}`
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function showSettingsPreview(
  effectiveSettings: NotificationSettings,
  playSound: boolean
): Promise<void> {
  const win = ensureWindow()
  await waitUntilReady(win)
  if (win.isDestroyed()) return

  const lang = resolveLanguage(db.getSettings().language)
  const previewT = getTranslations(lang).settings.notifications
  const previewItem: NotificationHistoryItem = {
    id: 'preview',
    title: previewT.previewTitle,
    body: previewT.previewBody,
    link: '',
    feedName: 'CyberFeeds',
    createdAt: Date.now(),
    receivedAt: Date.now()
  }

  displayStack.length = 0
  displayStack.push(previewItem)

  applyPositionToWindow(win, 1, effectiveSettings)
  win.webContents.send(
    'notifier:stack',
    displayStack,
    effectiveSettings,
    lang,
    db.getUnseenNotificationCount(),
    resolveDisplayMode(effectiveSettings, displayStack.length),
    db.getSettings().theme || 'dark',
    db.getSettings().tint,
    db.getSettings().colorIntensity
  )
  win.setAlwaysOnTop(true, 'screen-saver')
  win.setIgnoreMouseEvents(false)
  if (!win.isVisible()) win.showInactive()
  reassertNotifierPosition(win, 1, effectiveSettings)

  if (hideTimer) clearTimeout(hideTimer)
  if (!isHovering) {
    hideTimer = setTimeout(() => {
      hideNotifierWindow()
    }, effectiveSettings.duration + 500)
  }

  if (playSound) playNotificationSound(effectiveSettings)
}

export function registerNotifierIpc(): void {
  ipcMain.on('notifier:muteFeed', (_, feedId: string) => {
    muteFeed(feedId)
  })

  ipcMain.on('notifier:dismiss', (_, id: string) => {
    const idx = displayStack.findIndex((n) => n.id === id)
    if (idx !== -1) displayStack.splice(idx, 1)
    if (displayStack.length === 0) {
      hideNotifierWindow()
    }
  })

  ipcMain.on('notifier:clearAll', () => {
    hideNotifierWindow()
  })

  ipcMain.on('notifier:markRead', (_, articleId: string) => {
    if (articleId) db.markArticleRead(articleId, true)
  })

  ipcMain.on('notifier:snooze', (_, minutes: number) => {
    // The minutes cross the sandbox and become a timestamp: clamp them to a
    // day so a malformed payload cannot park the notifier in the far future.
    const amount =
      typeof minutes === 'number' && Number.isFinite(minutes)
        ? Math.min(1440, Math.max(1, Math.floor(minutes)))
        : 0
    if (!amount) return
    cancelPendingBatch()
    settings = { ...settings, snoozedUntil: Date.now() + amount * 60_000 }
    db.saveSettings({ ...db.getSettings(), notifications: settings })
    hideNotifierWindow()
  })

  ipcMain.on('notifier:openInApp', (_, feedId: string, articleId: string) => {
    if (settings.closeOnViewInApp) {
      hideNotifierWindow()
    }
    // Address the main window by reference: picking "any window that is not
    // the notifier" from getAllWindows() could hit the tray menu window and
    // silently drop the event (the main renderer never received it).
    const mainWin = getMainWindow()
    if (mainWin && !mainWin.isDestroyed()) {
      restoreMainWindow()
      mainWin.webContents.send('app:openArticle', { feedId, articleId })
    }
  })

  ipcMain.on('notifier:openHistory', () => {
    hideNotifierWindow()
    const mainWin = getMainWindow()
    if (mainWin && !mainWin.isDestroyed()) {
      restoreMainWindow()
      mainWin.webContents.send('app:openHistory')
    }
  })

  ipcMain.on('notifier:openSettings', (_, tab?: string) => {
    hideNotifierWindow()
    const mainWin = getMainWindow()
    if (mainWin && !mainWin.isDestroyed()) {
      restoreMainWindow()
      mainWin.webContents.send('app:openSettings', tab || 'notifications')
    }
  })

  ipcMain.on('notifier:resize', (_, height: number) => {
    if (!notifierWindow || notifierWindow.isDestroyed() || !height || height <= 0) return
    const s = activePopupSettings ?? settings
    const { workArea: wa } = resolveDisplay(s)
    const {
      winW,
      winH: targetH,
      zoom
    } = computeNotifierWindowSize({
      workArea: wa,
      marginX: s.marginX,
      marginY: s.marginY,
      maxHeight: s.maxHeight,
      popupScale: s.popupScale,
      popupWidth: s.popupWidth,
      desiredCssHeight: height
    })
    applyZoomFactor(notifierWindow, zoom)
    const currentBounds = notifierWindow.getBounds()
    if (currentBounds.height === targetH && currentBounds.width === winW) return
    const { x, y } = calcPosition(winW, targetH, s)
    notifierWindow.setBounds({ x, y, width: winW, height: targetH }, false)
    if (process.platform === 'win32') {
      notifierWindow.setPosition(x, y, false)
    }
  })

  // Tells the renderer whether the OS cursor is currently inside the notifier
  // window bounds. Card dismissal (fade + resize) and focus changes can emit
  // spurious mouseleave/blur events while the cursor never left the popup, so
  // the auto-hide countdown must only resume on a verified cursor exit.
  ipcMain.handle('notifier:isCursorOverWindow', () => {
    if (!notifierWindow || notifierWindow.isDestroyed() || !notifierWindow.isVisible()) {
      return false
    }
    try {
      const pt = screen.getCursorScreenPoint()
      const b = notifierWindow.getBounds()
      return pt.x >= b.x && pt.x < b.x + b.width && pt.y >= b.y && pt.y < b.y + b.height
    } catch {
      return false
    }
  })

  ipcMain.on('notifier:hover', (_, hovering: boolean) => {
    isHovering = hovering
    if (isHovering) {
      if (hideTimer) clearTimeout(hideTimer)
    } else {
      if (displayStack.length > 0) {
        if (hideTimer) clearTimeout(hideTimer)
        hideTimer = setTimeout(() => {
          hideNotifierWindow()
        }, settings.duration + 500)
      } else {
        hideNotifierWindow()
      }
    }
  })

  /**
   * Preview handler.
   * Accepts OPTIONAL notification settings from the renderer (the UI's local state),
   * so the preview reflects what the user currently has typed — even before Save.
   * Re-entrant: changing position while a preview is up just moves the window.
   */
  ipcMain.handle(
    'notifier:preview',
    async (_, tempNotifSettings?: NotificationSettings, playSound = true) => {
      try {
        const effectiveSettings: NotificationSettings = tempNotifSettings
          ? { ...settings, ...tempNotifSettings }
          : settings
        await showSettingsPreview(effectiveSettings, playSound !== false)
      } catch (err) {
        console.error('[Notifier] Preview error:', err)
      }
      return true
    }
  )
}
