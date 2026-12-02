/**
 * Whether a real quit is in progress.
 *
 * Electron has no such flag, but the window close handler and the tray both need
 * it: closing the window to the tray must not be mistaken for a quit, and a quit
 * must let the window close for real. Keeping the flag here gives it one owner
 * instead of a cast on the Electron app object at every call site.
 */
let quitting = false

/** True once a real quit started. */
export function isQuitting(): boolean {
  return quitting
}

/** Record that a real quit started, so close handlers stop holding the window. */
export function markQuitting(): void {
  quitting = true
}
