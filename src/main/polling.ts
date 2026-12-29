import type { ParsedArticle } from '../shared/types'
import { Worker } from 'worker_threads'
import path from 'path'
import { app, BrowserWindow } from 'electron'
import * as db from './db'
import type { Feed, Article } from './types'
import { setTrayActivity, rebuildTrayMenu } from './tray'
import { setPollingBatchHold } from './notifications'
import { resolveLanguage } from '../shared/languages'

let pollingTimer: ReturnType<typeof setInterval> | null = null
let startupPollTimer: ReturnType<typeof setTimeout> | null = null
let isPolling = false
let pendingPoll = false
let pendingPollOptions: PollOptions | null = null
let pendingPollCompleters: Array<() => void> = []

const POLL_WATCHDOG_MS = 5 * 60 * 1000 // 5 minutes

/**
 * One running poll. The watchdog and the completion flag live per cycle
 * instead of in module globals: when a worker finishes and the next cycle
 * starts immediately, the old worker's `exit` event must not clear the new
 * cycle's watchdog or flip its `isPolling` back to false.
 */
interface PollCycle {
  updatedFeeds: Set<string>
  worker: Worker
  onComplete?: () => void
  watchdog: ReturnType<typeof setTimeout> | null
  finished: boolean
}
let activeCycle: PollCycle | null = null

/** End a cycle exactly once; only the current one may drive the global state. */
function finishCycle(cycle: PollCycle, terminate = false): void {
  if (cycle.finished) return
  cycle.finished = true
  if (cycle.watchdog) {
    clearTimeout(cycle.watchdog)
    cycle.watchdog = null
  }
  if (terminate) void cycle.worker.terminate()

  const ownsState = activeCycle === cycle
  if (ownsState) {
    activeCycle = null
    isPolling = false
    setTrayActivity('polling', false)
    if (!pendingPoll) {
      setPollingBatchHold(false)
    }
    rebuildTrayMenu()
  }
  if (cycle.updatedFeeds.size) onArticlesUpdated?.([...cycle.updatedFeeds])
  cycle.onComplete?.()
  if (ownsState) runPendingPoll()
}
export interface PollOptions {
  /** Do not create notification history or popups for an initial/backfill sync. */
  suppressNotifications?: boolean
  /** Suppress only feeds that have never completed a first fetch yet. */
  suppressNotificationFeedIds?: string[]
  /** Lower this for large imports to reduce CPU, memory, and connection pressure. */
  concurrency?: number
  /** Skip database-wide auto-cleanup after targeted single/folder/import polls. */
  skipAutoCleanup?: boolean
}

let onArticlesUpdated: ((feedIds: string[]) => void) | undefined

export function setOnArticlesUpdated(callback: (feedIds: string[]) => void): void {
  onArticlesUpdated = callback
}

let onNewArticlesCallback:
  | ((
      feedId: string,
      insertedArticles: Article[],
      feedTitle: string,
      feedIcon?: string,
      options?: PollOptions,
      notifiableArticles?: Article[]
    ) => void)
  | null = null
let onAutoCleanupCallback:
  ((res: { deletedArticles: number; purgedTrash: number }) => void) | null = null

export function setOnNewArticles(
  cb: (
    feedId: string,
    insertedArticles: Article[],
    feedTitle: string,
    feedIcon?: string,
    options?: PollOptions,
    notifiableArticles?: Article[]
  ) => void
): void {
  onNewArticlesCallback = cb
}

export function setOnAutoCleanup(
  cb: (res: { deletedArticles: number; purgedTrash: number }) => void
): void {
  onAutoCleanupCallback = cb
}

function getWorkerPath(): string {
  // In dev: out/main/feed-fetcher.worker.js (electron-vite builds it)
  // In prod: same location relative to app
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'app.asar', 'out', 'main', 'feed-fetcher.worker.js')
  }
  return path.join(app.getAppPath(), 'out', 'main', 'feed-fetcher.worker.js')
}

function runPendingPoll(): void {
  if (!pendingPoll) return

  console.log('[Polling] Starting pending poll...')
  const options = pendingPollOptions ?? undefined
  const completers = pendingPollCompleters
  pendingPoll = false
  pendingPollOptions = null
  pendingPollCompleters = []
  setPollingBatchHold(true)
  void pollFeeds(
    undefined,
    completers.length > 0 ? () => completers.forEach((done) => done()) : undefined,
    options
  )
}

export async function pollFeeds(
  feeds?: Feed[],
  onComplete?: () => void,
  options: PollOptions = {}
): Promise<void> {
  if (isPolling) {
    pendingPoll = true
    if (onComplete) pendingPollCompleters.push(onComplete)
    pendingPollOptions = {
      ...pendingPollOptions,
      ...options,
      // A silent import must not be followed by a normal poll that turns the
      // just-imported backlog into a notification storm.
      suppressNotifications: Boolean(
        pendingPollOptions?.suppressNotifications || options.suppressNotifications
      ),
      suppressNotificationFeedIds: [
        ...new Set([
          ...(pendingPollOptions?.suppressNotificationFeedIds ?? []),
          ...(options.suppressNotificationFeedIds ?? [])
        ])
      ]
    }
    return
  }
  isPolling = true
  pendingPoll = false
  pendingPollOptions = null

  let settings: ReturnType<typeof db.getSettings>
  try {
    settings = db.getSettings()
  } catch (err) {
    console.error('[Polling] Could not read settings, aborting cycle:', err)
    isPolling = false
    setPollingBatchHold(false)
    onComplete?.()
    return
  }
  if (!settings.pollingEnabled && !feeds) {
    console.log('[Polling] Automatic polling is globally disabled, skipping cycle.')
    isPolling = false
    setPollingBatchHold(false)
    onComplete?.()
    return
  }

  if (!feeds && settings.pollOnlyWhenUnfocused) {
    const windows = BrowserWindow.getAllWindows()
    const isAppFocused = windows.some((w) => !w.isDestroyed() && w.isFocused())
    if (isAppFocused) {
      console.log(
        '[Polling] Application is currently focused and pollOnlyWhenUnfocused is enabled, skipping background poll cycle.'
      )
      isPolling = false
      setPollingBatchHold(false)
      onComplete?.()
      return
    }
  }

  const feedsToFetch = feeds || db.getFeeds().filter((f) => !f.disabled)
  const uninitializedFeedIds = !feeds
    ? feedsToFetch.filter((feed) => feed.lastFetched == null).map((feed) => feed.id)
    : []
  const pollOptions: PollOptions =
    uninitializedFeedIds.length > 0
      ? {
          ...options,
          suppressNotificationFeedIds: [
            ...new Set([...(options.suppressNotificationFeedIds ?? []), ...uninitializedFeedIds])
          ]
        }
      : options
  console.log(`[Polling] Starting poll cycle for ${feedsToFetch.length} feeds (Manual: ${!!feeds})`)

  if (feedsToFetch.length === 0) {
    console.log('[Polling] No feeds to fetch, stopping cycle.')
    isPolling = false
    setPollingBatchHold(false)
    onComplete?.()
    return
  }

  const workerPath = getWorkerPath()
  let worker: Worker
  try {
    worker = new Worker(workerPath, {
      workerData: {
        feeds: feedsToFetch.map((f) => ({ id: f.id, url: f.url })),
        language: resolveLanguage(db.getSettings().language),
        concurrency: (() => {
          const requestedConcurrency = Number(pollOptions.concurrency ?? 5)
          return Number.isFinite(requestedConcurrency)
            ? Math.max(1, Math.min(5, Math.round(requestedConcurrency)))
            : 5
        })()
      }
    })
  } catch (err) {
    console.error('[Polling] Could not start the feed worker:', err)
    isPolling = false
    setPollingBatchHold(false)
    onComplete?.()
    return
  }

  const cycle: PollCycle = {
    worker,
    onComplete,
    watchdog: null,
    finished: false,
    updatedFeeds: new Set()
  }
  activeCycle = cycle
  setTrayActivity('polling', true)
  setPollingBatchHold(true)

  cycle.watchdog = setTimeout(() => {
    console.error(
      `[Polling] Watchdog triggered: worker did not complete within ${POLL_WATCHDOG_MS / 1000}s, terminating`
    )
    finishCycle(cycle, true)
  }, POLL_WATCHDOG_MS)

  worker.on(
    'message',
    (result: {
      feedId: string
      articles: ParsedArticle[]
      error?: string
      lastFetched: number
      done?: boolean
    }) => {
      if (cycle.finished) return
      if (result.done) {
        console.log('[Polling] Cycle complete.')
        // Auto cleanup only on full poll cycles unless explicitly skipped
        const settings = db.getSettings()
        const shouldRunAutoCleanup = !feeds && !pollOptions.skipAutoCleanup
        if (shouldRunAutoCleanup && settings.autoCleanup && settings.cleanupReadDays > 0) {
          try {
            console.log(
              `[Polling] Running auto-cleanup (days: ${settings.cleanupReadDays}, scope: ${settings.cleanupScope || 'all'})`
            )
            const res = db.cleanupOldArticles(
              settings.cleanupReadDays,
              settings.cleanupScope || 'all'
            )
            if (
              settings.cleanupShowBanner !== false &&
              (res.deletedArticles > 0 || res.purgedTrash > 0)
            ) {
              onAutoCleanupCallback?.(res)
            }
          } catch (err) {
            console.error('[Polling] Cleanup error:', err)
          }
        } else if (!feeds) {
          try {
            db.purgeOldTrash(db.TRASH_RETENTION_DAYS)
          } catch (err) {
            console.error('[Polling] Trash cleanup error:', err)
          }
        }
        finishCycle(cycle, true)
        return
      }

      const { feedId, articles, error, lastFetched } = result

      if (error) {
        // Increment error count (leave lastFetched untouched so a future successful
        // poll does not treat intervening articles as re-discoveries)
        const feed = db.getFeedById(feedId)
        if (feed) {
          db.updateFeed({ id: feedId, errorCount: (feed.errorCount || 0) + 1 })
        }
        return
      }

      // Capture the previous lastFetched *before* updating — we need it to
      // distinguish genuinely new articles from re-discoveries caused by
      // auto-cleanup deleting old articles that the RSS feed still serves.
      const prevFeed = db.getFeedById(feedId)
      const prevLastFetched = prevFeed?.lastFetched ?? 0

      // Reset error count on success
      db.updateFeed({ id: feedId, errorCount: 0, lastFetched })

      if (articles.length > 0) {
        // The worker reports parsed fields only; read/starred state is set here.
        const inserted = db.insertArticles(
          articles.map((a) => ({ ...a, read: 0, starred: 0, deletedAt: null }))
        )
        console.log(`[Polling] Feed ${feedId}: ${articles.length} found, ${inserted.length} new.`)
        if (inserted.length > 0) cycle.updatedFeeds.add(feedId)
        if (inserted.length > 0 && onNewArticlesCallback) {
          const feed = db.getFeedById(feedId)

          // Filter out re-discovered articles: if the feed was fetched before,
          // only notify about articles published after the previous fetch
          // (with a 5-minute tolerance for clock skew / delayed publishing).
          // Articles published before that window are re-inserts from cleanup
          // and should be stored silently.
          const CLOCK_TOLERANCE_MS = 5 * 60 * 1000
          const notifiedIds = db.getNotifiedArticleIds(
            inserted.map((a) => a.id),
            inserted.map((a) => a.link).filter(Boolean)
          )
          const notifiable =
            prevLastFetched > 0
              ? inserted.filter((a) => {
                  if (notifiedIds.has(a.id) || (a.link && notifiedIds.has(a.link))) return false
                  const pub =
                    typeof a.pubDate === 'number' && !isNaN(a.pubDate) ? a.pubDate : lastFetched
                  return pub >= prevLastFetched - CLOCK_TOLERANCE_MS
                })
              : inserted.filter(
                  (a) => !notifiedIds.has(a.id) && (!a.link || !notifiedIds.has(a.link))
                )

          if (notifiable.length < inserted.length) {
            console.log(
              `[Polling] Feed ${feedId}: suppressed ${inserted.length - notifiable.length} re-discovered article notification(s)`
            )
          }

          onNewArticlesCallback(
            feedId,
            inserted,
            feed?.title || '',
            feed?.icon || undefined,
            pollOptions,
            notifiable
          )
        }
      } else {
        console.log(`[Polling] Feed ${feedId}: No articles found.`)
      }
    }
  )

  worker.on('error', (err) => {
    console.error('[Polling] Worker error:', err)
    finishCycle(cycle)
  })

  worker.on('exit', () => {
    finishCycle(cycle)
  })
}

/**
 * Wait for an explicit/manual poll to finish, including any poll already in
 * progress. `pollFeeds` remains fire-and-forget for scheduled polling, while
 * UI actions need an accurate completion boundary.
 */
export function pollFeedsAndWait(feeds?: Feed[], options?: PollOptions): Promise<void> {
  return new Promise((resolve) => {
    const startWhenIdle = (): void => {
      if (isPolling) {
        setTimeout(startWhenIdle, 50)
        return
      }
      void pollFeeds(feeds, resolve, options)
    }
    startWhenIdle()
  })
}

export function startPolling(intervalMinutes: number, isInitialStartup = false): void {
  stopPolling()
  const settings = db.getSettings()
  const interval = Math.max(1, isNaN(intervalMinutes) ? 15 : intervalMinutes)
  console.log(
    `[Polling] Initializing background polling every ${interval} minutes. (Startup: ${isInitialStartup})`
  )

  if (isInitialStartup) {
    if (settings.fetchOnStartup !== false) {
      const delaySec =
        typeof settings.fetchOnStartupDelay === 'number' ? settings.fetchOnStartupDelay : 15
      if (delaySec > 0) {
        console.log(`[Polling] Scheduling initial startup poll in ${delaySec}s...`)
        startupPollTimer = setTimeout(() => {
          startupPollTimer = null
          pollFeeds()
        }, delaySec * 1000)
      } else {
        pollFeeds()
      }
    } else {
      console.log('[Polling] Initial startup poll is disabled by user setting.')
    }
  }

  pollingTimer = setInterval(
    () => {
      console.log('[Polling] Interval triggered.')
      pollFeeds()
    },
    interval * 60 * 1000
  )
}

export function stopPolling(): void {
  if (startupPollTimer) {
    clearTimeout(startupPollTimer)
    startupPollTimer = null
  }
  if (pollingTimer) {
    clearInterval(pollingTimer)
    pollingTimer = null
  }
}

/** Cancel a feed fetch already in progress when polling is paused. */
export function cancelActivePoll(): void {
  // Drop any queued follow-up poll too: otherwise terminating the worker would
  // immediately start the queued cycle after the user paused polling.
  pendingPoll = false
  pendingPollOptions = null
  const completers = pendingPollCompleters
  pendingPollCompleters = []
  for (const done of completers) done()
  if (!activeCycle) return
  console.log('[Polling] Cancelling active fetch because polling was paused.')
  void activeCycle.worker.terminate()
}

export function restartPolling(intervalMinutes: number): void {
  stopPolling()
  startPolling(intervalMinutes, false)
}
