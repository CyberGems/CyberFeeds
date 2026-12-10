export interface PendingSave {
  /** Replaces any scheduled run with this one, to execute after `delayMs`. */
  schedule(run: () => void, delayMs: number): void
  /** Runs the scheduled work now, if any. */
  flush(): void
  /** Drops the scheduled work. */
  cancel(): void
}

/**
 * Coalesces rapid edits into one delayed run and lets the owner flush it
 * before going away, so the last change is never lost to a debounce window.
 */
export function createPendingSave(): PendingSave {
  let timer: ReturnType<typeof setTimeout> | null = null
  let pending: (() => void) | null = null

  const clear = (): void => {
    if (timer) clearTimeout(timer)
    timer = null
  }

  return {
    schedule(run, delayMs) {
      clear()
      pending = run
      timer = setTimeout(() => {
        timer = null
        const work = pending
        pending = null
        work?.()
      }, delayMs)
    },
    flush() {
      if (!pending) return
      clear()
      const work = pending
      pending = null
      work()
    },
    cancel() {
      clear()
      pending = null
    }
  }
}
