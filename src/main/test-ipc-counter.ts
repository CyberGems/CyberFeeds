import { ipcMain } from 'electron'

/**
 * Counts IPC invocations per channel so the e2e can prove an action ran once.
 *
 * It is installed before the handlers are registered and does nothing unless
 * CYBERFEEDS_TEST_IPC_COUNTS is set, so real runs pay nothing and the counts are
 * only readable through Playwright's main-process evaluation.
 */
export function installIpcCounter(): void {
  if (!process.env.CYBERFEEDS_TEST_IPC_COUNTS) return

  const counts: Record<string, number> = {}
  const originalHandle = ipcMain.handle.bind(ipcMain)
  ipcMain.handle = (channel, listener) =>
    originalHandle(channel, (event, ...args) => {
      counts[channel] = (counts[channel] ?? 0) + 1
      return listener(event, ...args)
    })
  ;(globalThis as { __ipcCounts?: Record<string, number> }).__ipcCounts = counts
}
