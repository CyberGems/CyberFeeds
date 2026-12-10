interface PendingEntry<T> {
  resolve: (value: T) => void
  timer: ReturnType<typeof setTimeout>
}

/**
 * Requests waiting for a worker reply.
 *
 * Every request settles exactly once: with its reply, with the timeout value,
 * or with the failure value when the worker dies. A crashed worker therefore
 * cannot leave callers hanging until their timeout, and no entry survives its
 * request.
 */
export class PendingRequests<T> {
  private entries = new Map<string, PendingEntry<T>>()

  get size(): number {
    return this.entries.size
  }

  /** Registers a request; `onTimeout` produces the value used when it expires. */
  request(id: string, resolve: (value: T) => void, timeoutMs: number, onTimeout: () => T): void {
    const timer = setTimeout(() => {
      const entry = this.entries.get(id)
      if (!entry) return
      this.entries.delete(id)
      entry.resolve(onTimeout())
    }, timeoutMs)
    this.entries.set(id, { resolve, timer })
  }

  /** Resolves one request with a reply. Returns false when it already settled. */
  settle(id: string, value: T): boolean {
    const entry = this.entries.get(id)
    if (!entry) return false
    clearTimeout(entry.timer)
    this.entries.delete(id)
    entry.resolve(value)
    return true
  }

  /** Resolves every pending request. Returns how many there were. */
  failAll(value: T): number {
    const entries = [...this.entries.values()]
    this.entries.clear()
    for (const entry of entries) {
      clearTimeout(entry.timer)
      entry.resolve(value)
    }
    return entries.length
  }
}
