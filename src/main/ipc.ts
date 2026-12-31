import {
  ipcMain,
  shell,
  dialog,
  screen,
  Menu,
  MenuItemConstructorOptions,
  BrowserWindow,
  clipboard,
  nativeImage,
  WebContents
} from 'electron'
import crypto from 'crypto'
import path from 'path'
import fs from 'fs'
import os from 'os'
import { Worker } from 'worker_threads'
import { app } from 'electron'
import { measureRead } from './startup-metrics'
import { execFile } from 'child_process'
import * as db from './db'
import { sanitizeIncomingSettings } from './settings-payload'
import { PendingRequests } from './pending-requests'
import * as polling from './polling'
import { importOpml, exportOpml } from './opml'
import { renderArticlePdf } from './article-pdf'
import { sanitizePdfFileName } from './article-pdf-document'
import { updateNotifierSettings, updateNotifierTheme, pruneFeedFilter } from './notifications'
import { setAutoUpdate } from './updater'
import { rebuildTrayMenu, rebuildGlobalShortcuts, refreshTrayTooltip } from './tray'
import { scheduleTrayPinTip, updateTrayPinTipAppearance } from './tray-pin-tip'
import {
  performAutoBackup,
  listAutoBackups,
  restoreAutoBackup,
  deleteAutoBackup,
  getResolvedBackupDirectory,
  rescheduleAutoBackup
} from './auto-backup'
import { getTranslations, type TranslationCatalog } from '../shared/translations'
import {
  DEFAULT_LANGUAGE,
  alternateLanguage,
  isSupportedLanguage,
  resolveLanguage
} from '../shared/languages'
import { DEFAULT_SETTINGS, type AppSettings } from '../shared/types'
import { normalizeShortcuts } from '../shared/shortcuts'
import { sanitizeArticleQuery, sanitizeStringArray } from './ipc-validation'
import { writeFileAtomicSync } from './atomic-write'

/** Fields read from a parser item when building an article row. */
interface ParsedItem {
  /** Some feeds nest the author in an object, others expose a string. */
  author?: string | { name?: string }
  creator?: string
  guid?: string | { '#text'?: string }
  id?: string
  link?: string
  title?: string
  pubDate?: string
  contentSnippet?: string
  snippet?: string
  thumbnail?: string
  [key: string]: unknown
}

interface ParsedFeedResult {
  title?: string
  description?: string
  link?: string
  items?: ParsedItem[]
  resolvedUrl?: string
}

interface CachedPreview {
  inputUrl: string
  resolvedUrl: string
  channelPageUrl?: string
  parsed: ParsedFeedResult
  icon?: string
  cachedAt: number
}

const PREVIEW_CACHE_TTL_MS = 2 * 60 * 1000
const PREVIEW_CACHE_MAX_ENTRIES = 10
const previewCache: CachedPreview[] = []

function pruneExpiredPreviews(now = Date.now()): void {
  for (let i = previewCache.length - 1; i >= 0; i--) {
    if (now - previewCache[i].cachedAt > PREVIEW_CACHE_TTL_MS) {
      previewCache.splice(i, 1)
    }
  }
}

function cachePreview(entry: CachedPreview): void {
  pruneExpiredPreviews(entry.cachedAt)
  for (let i = previewCache.length - 1; i >= 0; i--) {
    if (
      previewCache[i].inputUrl === entry.inputUrl ||
      previewCache[i].resolvedUrl === entry.resolvedUrl
    ) {
      previewCache.splice(i, 1)
    }
  }
  previewCache.push(entry)
  while (previewCache.length > PREVIEW_CACHE_MAX_ENTRIES) {
    previewCache.shift()
  }
}

function consumeCachedPreview(normalizedInputUrl: string): CachedPreview | null {
  pruneExpiredPreviews()
  const idx = previewCache.findIndex(
    (entry) => entry.inputUrl === normalizedInputUrl || entry.resolvedUrl === normalizedInputUrl
  )
  if (idx < 0) return null
  const [entry] = previewCache.splice(idx, 1)
  return entry
}

function resolveFeedIcon(
  feedUrl: string,
  parsedLink?: string,
  channelPageUrl?: string
): string | undefined {
  const suiteIcon = getSuiteReleaseIcon(feedUrl)
  if (suiteIcon) return suiteIcon
  try {
    const feedLink = parsedLink || channelPageUrl || feedUrl
    const domain = new URL(feedLink).hostname
    return `https://www.google.com/s2/favicons?domain=${domain}&sz=32`
  } catch {
    return undefined
  }
}
import { textEditCommands, type TextEditCommand } from '../shared/text-edit'
import { isRedditSourceUrl, normalizeFeedUrl } from '../shared/reddit'
import {
  isYouTubeUrl,
  getYouTubeCanonicalGuid,
  extractYouTubeVideoId,
  getYouTubeThumbnailUrl,
  extractYouTubeDescription,
  extractYouTubeViews,
  buildYouTubeArticleContent
} from '../shared/youtube'
import { robustParse } from './feed-parse'
import { resolveYouTubeFeedUrl } from './youtube-resolve'
import { isPublicHttpUrl, safeFetch } from './safe-fetch'
import { isPublicThumbnailPage } from './thumbnail-source'
import { redditMarkupThumbnail } from './reddit-thumbnails'
import type { Feed, Folder } from './types'

/**
 * Official icons for CyberGems suite release feeds.
 *
 * When a user adds a suite release feed (e.g. CyberFeeds releases.atom),
 * the generic Google S2 favicon for github.com would be misleading, so we
 * serve the app official icon instead as an inline data URL (no network,
 * works offline, identical in dev and in the packaged installer).
 *
 * To cover more suite apps later, extend SUITE_RELEASE_ICON_FILES with
 * lowercase "owner/repo" keys pointing at each app icon file.
 */

const SUITE_RELEASE_ICON_FILES: Record<string, string> = {
  'cybergems/cyberfeeds': 'icon.png'
}

let cachedSuiteIcons: Record<string, string> | null = null

function loadSuiteReleaseIcons(): Record<string, string> {
  if (cachedSuiteIcons) return cachedSuiteIcons
  const loaded: Record<string, string> = {}
  // resources dir sits next to the project root both in dev (out/main/..)
  // and in the packaged app (app.asar.unpacked/resources or Resources).
  const candidates = [
    path.join(app.getAppPath(), 'resources'),
    path.join(process.resourcesPath, 'resources'),
    path.join(process.resourcesPath, 'app.asar.unpacked', 'resources')
  ]
  for (const [key, file] of Object.entries(SUITE_RELEASE_ICON_FILES)) {
    for (const dir of candidates) {
      try {
        const buf = fs.readFileSync(path.join(dir, file))
        loaded[key] = `data:image/png;base64,${buf.toString('base64')}`
        break
      } catch {
        /* try next candidate */
      }
    }
  }
  cachedSuiteIcons = loaded
  return loaded
}

/**
 * Returns the official suite icon for a release feed URL, if it belongs
 * to a known CyberGems repo (github.com/owner/repo/releases.atom).
 */
function getSuiteReleaseIcon(feedUrl: string): string | undefined {
  let parsed: URL
  try {
    const trimmed = feedUrl.trim()
    parsed = new URL(trimmed.toLowerCase().startsWith('http') ? trimmed : `https://${trimmed}`)
  } catch {
    return undefined
  }
  if (!/^(www\.)?github\.com$/i.test(parsed.hostname)) return undefined
  const m = parsed.pathname.match(/^\/([^/]+)\/([^/]+)\/releases\.atom\/?$/i)
  if (!m) return undefined
  return loadSuiteReleaseIcons()[`${m[1].toLowerCase()}/${m[2].toLowerCase()}`]
}

/**
 * Sync the Windows login item with the current settings. When the app is set
 * to both start with Windows and start minimized, the login item is registered
 * with a `--hidden` arg so the startup launch can be told apart from a manual
 * one (which should always show the window).
 */
export function setAutoStart(autoStart: boolean, startMinimized: boolean): void {
  try {
    app.setLoginItemSettings({
      openAtLogin: autoStart,
      args: autoStart && startMinimized ? ['--hidden'] : []
    })
  } catch {
    /* ignore */
  }
}

// The settings payload crosses the sandbox: sanitizeIncomingSettings checks
// every field that reaches a capability, and every side effect of the save
// takes its values from the sanitized object, never from the raw payload.

export function openInConfiguredBrowser(url: string): void {
  // The url crosses the sandbox, so only web and mail links reach the
  // system browser or the configured one: any other scheme (file:, custom
  // handlers) is dropped here, for every caller at once.
  if (typeof url !== 'string') return
  try {
    const parsed = new URL(url)
    if (
      parsed.protocol !== 'https:' &&
      parsed.protocol !== 'http:' &&
      parsed.protocol !== 'mailto:'
    )
      return
  } catch {
    return
  }
  let targetUrl = url
  if (typeof targetUrl === 'string' && targetUrl.includes('old.reddit.com/')) {
    targetUrl = targetUrl
      .replace('https://old.reddit.com/', 'https://www.reddit.com/')
      .replace('http://old.reddit.com/', 'https://www.reddit.com/')
  }
  const settings = db.getSettings()
  if (settings.customBrowserPath) {
    execFile(settings.customBrowserPath, [targetUrl], (err: Error | null) => {
      if (err) {
        console.error('Failed to open custom browser:', err)
        shell.openExternal(targetUrl)
      }
    })
  } else {
    shell.openExternal(targetUrl)
  }
}

function uuid(): string {
  return crypto.randomUUID()
}

// Content extractor worker (persistent, reused across requests)
let extractorWorker: Worker | null = null
interface ExtractedContent {
  html?: string
  thumbnail?: string
  error?: string
}

const pendingExtractions = new PendingRequests<ExtractedContent>()

function getExtractorWorker(): Worker {
  if (extractorWorker) return extractorWorker

  const workerPath = app.isPackaged
    ? path.join(process.resourcesPath, 'app.asar', 'out', 'main', 'content-extractor.worker.js')
    : path.join(app.getAppPath(), 'out', 'main', 'content-extractor.worker.js')

  extractorWorker = new Worker(workerPath)
  extractorWorker.on('message', (result: ExtractedContent & { reqId: string }) => {
    pendingExtractions.settle(result.reqId, result)
  })
  // A dead worker must settle its requests now instead of leaving them to the
  // timeout, and the next request starts a fresh worker.
  extractorWorker.on('error', () => {
    extractorWorker = null
    pendingExtractions.failAll({ error: 'Extractor unavailable' })
  })
  extractorWorker.on('exit', () => {
    extractorWorker = null
    pendingExtractions.failAll({ error: 'Extractor stopped' })
  })
  return extractorWorker
}

function extractContent(url: string, thumbnailOnly = false): Promise<ExtractedContent> {
  return new Promise((resolve) => {
    const reqId = uuid()
    pendingExtractions.request(reqId, resolve, 15000, () => ({ error: 'Timeout' }))
    try {
      getExtractorWorker().postMessage({
        reqId,
        url,
        thumbnailOnly,
        language: resolveLanguage(db.getSettings().language)
      })
    } catch (err) {
      pendingExtractions.settle(reqId, {
        error: err instanceof Error ? err.message : String(err)
      })
    }
  })
}

async function resolveArticleThumbnail(
  id: string
): Promise<{ id: string; thumbnail: string } | undefined> {
  const article = db.getArticleById(id)
  if (!article || article.deletedAt) return
  if (article.thumbnail) return { id, thumbnail: article.thumbnail }

  const url = URL.parse(article.link)
  const existingImage = isRedditSourceUrl(article.link)
    ? redditMarkupThumbnail(article.content)
    : undefined
  if (existingImage && db.fillArticleThumbnail(id, existingImage))
    return { id, thumbnail: existingImage }
  if (!url || !isPublicThumbnailPage(url)) return

  const { thumbnail } = await extractContent(url.href, true)
  if (thumbnail && db.fillArticleThumbnail(id, thumbnail)) return { id, thumbnail }
  return undefined
}

// Native dialogs are drawn by Windows, so their titles and filter names have to
// come from the catalog instead of being written inline in English.
function dialogText(): TranslationCatalog['mainProcess']['dialogs'] {
  return getTranslations(resolveLanguage(db.getSettings().language)).mainProcess.dialogs
}

export function registerIpc(): void {
  // ─── Feeds ───────────────────────────────────────────────────────────────

  ipcMain.handle('feeds:getAll', () => db.getFeeds())

  ipcMain.handle('feeds:add', async (_, url: string, folderId: string, customTitle?: string) => {
    try {
      const normalizedInput = normalizeFeedUrl(url)
      const findExistingFeed = (candidateUrl: string): Feed | undefined =>
        db
          .getFeeds()
          .find((f) => normalizeFeedUrl(f.url) === candidateUrl || f.url === candidateUrl)

      let feedUrl = normalizedInput
      let channelPageUrl: string | undefined
      let parsed: ParsedFeedResult
      let icon: string | undefined

      const cached = consumeCachedPreview(normalizedInput)
      if (cached) {
        feedUrl = cached.resolvedUrl
        channelPageUrl = cached.channelPageUrl
        parsed = cached.parsed
        icon = cached.icon
        if (findExistingFeed(feedUrl)) return { error: 'Feed already exists' }
      } else {
        if (isYouTubeUrl(feedUrl)) {
          if (!feedUrl.includes('youtube.com/feeds/videos.xml')) {
            channelPageUrl = feedUrl.startsWith('http') ? feedUrl : `https://${feedUrl}`
          }
          const ytFeed = await resolveYouTubeFeedUrl(feedUrl)
          if (ytFeed) feedUrl = ytFeed
        }

        // Check for duplicate (including alternate Reddit and YouTube URL forms)
        if (findExistingFeed(feedUrl)) return { error: 'Feed already exists' }

        // Parse to get title and canonical resolved URL (using robust fallback)
        parsed = (await robustParse(feedUrl)) as ParsedFeedResult
        if (parsed.resolvedUrl) feedUrl = parsed.resolvedUrl
        if (findExistingFeed(feedUrl)) return { error: 'Feed already exists' }

        icon = resolveFeedIcon(feedUrl, parsed.link, channelPageUrl)
      }

      const title = customTitle || parsed.title || feedUrl

      const feed: Feed = {
        id: uuid(),
        title,
        url: feedUrl,
        link: parsed.link || channelPageUrl,
        folderId,
        icon,
        errorCount: 0
      }
      db.addFeed(feed)

      // Immediately insert parsed articles if available from robustParse or preview cache
      let insertedCount = 0
      if (Array.isArray(parsed.items) && parsed.items.length > 0) {
        const initialArticles = parsed.items.slice(0, 100).map((item: ParsedItem) => {
          const ytGuid = getYouTubeCanonicalGuid(item)
          const guid =
            ytGuid ||
            item.guid?.['#text'] ||
            item.guid ||
            item.id ||
            item.link ||
            item.title ||
            String(Math.random())
          const id = crypto.createHash('sha1').update(`${feed.id}:${guid}`).digest('hex')
          const pubDate = item.pubDate ? new Date(item.pubDate).getTime() : Date.now()
          let content =
            item['content:encoded'] ||
            item.content?.['#text'] ||
            item.content ||
            item.description ||
            ''
          let snippet = item.contentSnippet || item.snippet || ''

          let thumbnail: string | undefined = item.thumbnail
          let link = item.link || ''
          const isYt = Boolean(ytGuid || isYouTubeUrl(link) || isYouTubeUrl(feedUrl))

          if (isYt) {
            const videoId =
              (ytGuid ? extractYouTubeVideoId(ytGuid) : null) ||
              extractYouTubeVideoId(link) ||
              (item.ytVideoId ? String(item.ytVideoId) : null)
            const ytDesc = extractYouTubeDescription(item)
            const views = extractYouTubeViews(item)
            const authorName =
              typeof item.author === 'object' ? item.author?.name : item.creator || item.author

            if (videoId) {
              link = `https://www.youtube.com/watch?v=${videoId}`
              thumbnail = getYouTubeThumbnailUrl(videoId)
              content = buildYouTubeArticleContent({
                videoId,
                title: String(item.title || '(No title)').trim(),
                description: ytDesc,
                views,
                author: authorName,
                lang: resolveLanguage(db.getSettings().language)
              })
            }
            if (ytDesc) snippet = ytDesc
          }

          if (!snippet && content) {
            snippet = String(content)
              .replace(/<[^>]*>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 400)
          }

          return {
            id,
            feedId: feed.id,
            title: String(item.title || '(No title)').trim(),
            link,
            pubDate: isNaN(pubDate) ? Date.now() : pubDate,
            content: String(content || ''),
            snippet: String(snippet || ''),
            author:
              typeof item.author === 'object'
                ? item.author?.name
                : item.creator || item.author || undefined,
            guid: String(guid),
            thumbnail,
            read: 0,
            starred: 0,
            deletedAt: null
          }
        })

        const inserted = db.insertArticles(initialArticles)
        insertedCount = inserted.length
        if (insertedCount > 0) {
          const now = Date.now()
          db.updateFeed({ id: feed.id, lastFetched: now })
          feed.lastFetched = now
        }
      }

      rebuildTrayMenu()

      // Only trigger a background poll if initial parsing yielded no inserted items
      if (insertedCount === 0) {
        polling.pollFeeds([feed], undefined, {
          suppressNotifications: true,
          skipAutoCleanup: true
        })
      }

      return { feed, insertedCount }
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('feeds:preview', async (_, url: string) => {
    try {
      const normalizedInput = normalizeFeedUrl(url)
      let previewUrl = normalizedInput
      let channelPageUrl: string | undefined
      if (isYouTubeUrl(previewUrl)) {
        if (!previewUrl.includes('youtube.com/feeds/videos.xml')) {
          channelPageUrl = previewUrl.startsWith('http') ? previewUrl : `https://${previewUrl}`
        }
        const ytFeed = await resolveYouTubeFeedUrl(previewUrl)
        if (ytFeed) previewUrl = ytFeed
      }
      const parsed = (await robustParse(previewUrl)) as ParsedFeedResult
      if (parsed.resolvedUrl) previewUrl = parsed.resolvedUrl
      const icon = resolveFeedIcon(previewUrl, parsed.link, channelPageUrl)

      cachePreview({
        inputUrl: normalizedInput,
        resolvedUrl: previewUrl,
        channelPageUrl,
        parsed,
        icon,
        cachedAt: Date.now()
      })

      return {
        title: parsed.title,
        description: parsed.description,
        link: parsed.link,
        icon,
        items: (parsed.items || [])
          .slice(0, 5)
          .map((i) => ({ title: i.title, pubDate: i.pubDate, link: i.link }))
      }
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('feeds:update', (_, id: string, changes: Partial<Feed>) => {
    // Spread the changes first: an `id` inside them must not replace the row id.
    db.updateFeed({ ...changes, id })
    rebuildTrayMenu()
    return db.getFeedById(id)
  })

  ipcMain.handle('feeds:delete', (_, id: string) => {
    db.deleteFeed(id)
    pruneFeedFilter(id)
    rebuildTrayMenu()
    return { ok: true }
  })

  ipcMain.handle('feeds:deleteAll', () => {
    // Stop an in-flight sync before removing its feed rows. Any already queued
    // poll is allowed to settle harmlessly against an empty feed list.
    polling.cancelActivePoll()
    const deleted = db.deleteAllFeeds()
    const current = db.getSettings()
    if ((current.notifications.feedFilters ?? []).length > 0) {
      const notifications = { ...current.notifications, feedFilters: [] }
      db.saveSettings({ ...current, notifications })
      updateNotifierSettings(notifications)
    }
    rebuildTrayMenu()
    return { ok: true, deleted }
  })

  ipcMain.handle('feeds:fetchOne', async (_, id: string) => {
    const feed = db.getFeedById(id)
    if (!feed) return { error: 'Feed not found' }
    await polling.pollFeedsAndWait([feed])
    return { ok: true }
  })

  ipcMain.handle('feeds:fetchAll', async () => {
    await polling.pollFeedsAndWait()
    return { ok: true }
  })

  ipcMain.handle('feeds:fetchFolder', async (_, folderId: string) => {
    const feeds = db.getFeeds().filter((f) => f.folderId === folderId)
    if (feeds.length > 0) {
      await polling.pollFeedsAndWait(feeds)
    }
    return { ok: true }
  })

  ipcMain.handle('feeds:togglePause', (_, id: string) => {
    const feed = db.getFeedById(id)
    if (feed) {
      const disabled = !feed.disabled
      db.updateFeed({ id, disabled })
      return { ok: true, disabled }
    }
    return { error: 'Feed not found' }
  })

  ipcMain.handle('feeds:togglePauseFolder', (_, folderId: string) => {
    const feeds = db.getFeeds().filter((f) => f.folderId === folderId)
    if (feeds.length === 0) return { ok: true }

    // Toggle based on the first feed's state
    const targetState = !feeds[0].disabled
    for (const f of feeds) {
      db.updateFeed({ id: f.id, disabled: targetState })
    }
    return { ok: true, disabled: targetState }
  })

  // ─── Folders ─────────────────────────────────────────────────────────────

  ipcMain.handle('folders:getAll', () => db.getFolders())

  ipcMain.handle('folders:add', (_, name: string) => {
    const folders = db.getFolders()
    const folder: Folder = { id: uuid(), name, sortOrder: folders.length }
    db.addFolder(folder)
    return folder
  })

  ipcMain.handle('settings:togglePolling', (event) => {
    const settings = db.getSettings()
    const pollingEnabled = !settings.pollingEnabled
    db.saveSettings({ ...settings, pollingEnabled })
    if (!pollingEnabled) {
      polling.cancelActivePoll()
    }
    rebuildTrayMenu()
    // Notify all renderer windows (the sender already refreshes, but this
    // keeps the same event-driven pattern the tray toggle uses).
    const win = event.sender ? BrowserWindow.fromWebContents(event.sender) : null
    if (win && !win.isDestroyed()) {
      win.webContents.send('settings:pollingToggled', pollingEnabled)
    }
    return { ok: true, pollingEnabled }
  })

  ipcMain.handle('folders:update', (_, id: string, name: string) => {
    db.updateFolder(id, name)
    return { ok: true }
  })

  ipcMain.handle('folders:delete', (_, id: string) => {
    db.deleteFolder(id)
    return { ok: true }
  })

  ipcMain.handle('folders:reorder', (_, ids: string[]) => {
    db.reorderFolders(sanitizeStringArray(ids))
    return { ok: true }
  })

  // ─── Articles ─────────────────────────────────────────────────────────────

  ipcMain.handle('articles:get', (_, query) => {
    return measureRead('list', () => db.getArticles(sanitizeArticleQuery(query)))
  })

  ipcMain.handle('articles:getCount', (_, query) => {
    return measureRead('count', () => db.getArticleCount(sanitizeArticleQuery(query)))
  })

  ipcMain.handle('articles:getTrashCount', () => {
    return db.getTrashCount()
  })

  ipcMain.handle('articles:getUnreadCounts', () => {
    return measureRead('group', () => db.getUnreadCountByFeed())
  })

  ipcMain.handle('articles:getToday', () => {
    return db.getTodayArticles()
  })

  ipcMain.handle('articles:markRead', (_, id: string, read: boolean) => {
    db.markArticleRead(id, read)
    rebuildTrayMenu()
    return { ok: true }
  })

  ipcMain.handle('articles:markAllRead', (_, feedId?: string) => {
    db.markAllRead(feedId)
    rebuildTrayMenu()
    return { ok: true }
  })

  ipcMain.handle('articles:markAllFilteredRead', (_, query?: db.ArticleQuery | boolean) => {
    db.markAllFilteredRead(typeof query === 'boolean' ? query : sanitizeArticleQuery(query))
    rebuildTrayMenu()
    return { ok: true }
  })

  ipcMain.handle('articles:deleteAllActive', (_, starredOnly?: boolean) => {
    db.deleteAllActiveArticles(Boolean(starredOnly))
    rebuildTrayMenu()
    return { ok: true }
  })

  ipcMain.handle('articles:deleteAllFiltered', (_, query?: db.ArticleQuery) => {
    db.deleteAllFilteredArticles(sanitizeArticleQuery(query))
    rebuildTrayMenu()
    return { ok: true }
  })

  ipcMain.handle('articles:unstarAll', () => {
    db.unstarAllArticles()
    return { ok: true }
  })

  ipcMain.handle('articles:star', (_, id: string, starred: boolean) => {
    db.starArticle(id, starred)
    return { ok: true }
  })

  ipcMain.handle('articles:pin', (_, id: string, pinned: boolean, pinnedAt?: number) => {
    const resolvedPinnedAt = db.pinArticle(id, Boolean(pinned), pinnedAt)
    return { ok: true, pinnedAt: resolvedPinnedAt }
  })

  ipcMain.handle('articles:delete', (_, id: string) => {
    db.deleteArticle(id)
    rebuildTrayMenu()
    return { ok: true }
  })

  ipcMain.handle('articles:deleteMultiple', (_, ids: string[]) => {
    db.deleteArticles(sanitizeStringArray(ids))
    rebuildTrayMenu()
    return { ok: true }
  })

  ipcMain.handle('articles:restore', (_, id: string) => {
    db.restoreArticle(id)
    rebuildTrayMenu()
    return { ok: true }
  })

  ipcMain.handle('articles:restoreMultiple', (_, ids: string[]) => {
    db.restoreArticles(sanitizeStringArray(ids))
    rebuildTrayMenu()
    return { ok: true }
  })

  ipcMain.handle('articles:restoreAllTrash', () => {
    db.restoreAllTrash()
    rebuildTrayMenu()
    return { ok: true }
  })

  ipcMain.handle('articles:purge', (_, id: string) => {
    db.purgeArticle(id)
    rebuildTrayMenu()
    return { ok: true }
  })

  ipcMain.handle('articles:purgeMultiple', (_, ids: string[]) => {
    db.purgeArticles(sanitizeStringArray(ids))
    rebuildTrayMenu()
    return { ok: true }
  })

  ipcMain.handle('articles:emptyTrash', () => {
    db.emptyTrash()
    rebuildTrayMenu()
    return { ok: true }
  })

  ipcMain.handle('articles:fetchContent', async (_, articleId: string) => {
    const article = db.getArticleById(articleId)
    if (!article) return { error: 'Article not found' }
    const result = await extractContent(article.link)
    return result
  })

  ipcMain.handle('articles:resolveThumbnails', async (_, ids: string[]) => {
    if (!db.getSettings().showArticleThumbnails) return []
    const results = await Promise.all(
      sanitizeStringArray(ids).slice(0, 4).map(resolveArticleThumbnail)
    )
    return results.filter((result) => result !== undefined)
  })

  ipcMain.handle('articles:getById', (_, id: string) => {
    return db.getArticleById(id)
  })

  // ─── Settings ─────────────────────────────────────────────────────────────

  ipcMain.handle('settings:get', () => db.getSettings())

  ipcMain.handle('settings:save', (_, settings) => {
    const current = db.getSettings()
    const incoming = sanitizeIncomingSettings(settings)
    if (!incoming) return { ok: false }

    // Normalize payload to avoid structured-clone issues and ensure full shape.
    // This prevents Electron IPC conversion failures on complex objects.
    const normalized: AppSettings = {
      ...incoming,
      hasSeenTrayPinTip: Boolean(current.hasSeenTrayPinTip || incoming.hasSeenTrayPinTip)
    }
    db.saveSettings(normalized)

    updateNotifierSettings(normalized.notifications)
    updateNotifierTheme(normalized.theme, normalized.tint, normalized.colorIntensity)
    updateTrayPinTipAppearance(
      normalized.theme,
      normalized.language,
      normalized.tint,
      normalized.colorIntensity
    )
    if (normalized.pollingInterval !== current.pollingInterval) {
      polling.restartPolling(normalized.pollingInterval)
    }

    // Auto-start
    setAutoStart(normalized.autoStart, normalized.startMinimized)

    // Auto-update toggle
    setAutoUpdate(normalized.autoUpdate)

    // Rebuild tray menu and global shortcuts
    rebuildTrayMenu()
    refreshTrayTooltip()
    if (!current.onboardingDone && normalized.onboardingDone && !normalized.hasSeenTrayPinTip) {
      scheduleTrayPinTip(1500)
    }
    if (normalized.shortcuts !== current.shortcuts) {
      rebuildGlobalShortcuts()
    }

    if (
      normalized.autoBackup?.frequency !== current.autoBackup?.frequency ||
      normalized.autoBackup?.enabled !== current.autoBackup?.enabled ||
      normalized.autoBackup?.customPath !== current.autoBackup?.customPath
    ) {
      rescheduleAutoBackup()
    }

    return { ok: true }
  })

  // ─── Notification History ─────────────────────────────────────────────────

  ipcMain.handle('notifications:getHistory', (_e, limit?: number) =>
    db.getNotificationHistory(limit)
  )
  ipcMain.handle('notifications:getTotalCount', () => db.getNotificationHistoryTotalCount())

  ipcMain.handle('notifications:clearHistory', () => {
    db.clearNotificationHistory()
    rebuildTrayMenu()
    return { ok: true }
  })

  // Renderer tells main the history was just opened/seen, so the notifier badge
  // can compute the same unseen count as the main-window badge.
  ipcMain.handle('notifications:markChecked', (_e, ts?: number) => {
    db.setNotificationsLastChecked(typeof ts === 'number' ? ts : Date.now())
    rebuildTrayMenu()
    return { ok: true }
  })

  // ─── OPML ─────────────────────────────────────────────────────────────────

  ipcMain.handle('opml:import', async (event) => {
    const win = event.sender ? BrowserWindow.fromWebContents(event.sender) : null
    const result = await dialog.showOpenDialog(win!, {
      filters: [{ name: 'OPML', extensions: ['opml', 'xml'] }],
      properties: ['openFile']
    })
    if (result.canceled || !result.filePaths[0]) return { canceled: true }

    const imported = importOpml(result.filePaths[0])
    const existingUrls = new Set(db.getFeeds().map((feed) => normalizeFeedUrl(feed.url)))
    const folders = db.getFolders()
    const foldersByName = new Map(folders.map((folder) => [folder.name, folder]))
    const newFeeds: Feed[] = []

    for (const item of imported.feeds) {
      const feedUrl = normalizeFeedUrl(item.url)
      if (existingUrls.has(feedUrl)) continue

      // Find or create each imported folder once, instead of querying SQLite
      // for every outline in the OPML document.
      let folderId = ''
      if (item.folderName) {
        const existingFolder = foldersByName.get(item.folderName)
        if (existingFolder) {
          folderId = existingFolder.id
        } else {
          const newFolder: Folder = {
            id: uuid(),
            name: item.folderName,
            sortOrder: foldersByName.size
          }
          db.addFolder(newFolder)
          foldersByName.set(item.folderName, newFolder)
          folderId = newFolder.id
        }
      }

      try {
        let icon: string | undefined
        try {
          const domain = new URL(item.link || feedUrl).hostname
          icon = `https://www.google.com/s2/favicons?domain=${domain}&sz=32`
        } catch {
          /* no icon */
        }

        newFeeds.push({
          id: uuid(),
          title: item.title,
          url: feedUrl,
          link: item.link,
          folderId,
          icon,
          errorCount: 0
        })
        existingUrls.add(feedUrl)
      } catch {
        /* skip malformed entry */
      }
    }

    db.addFeeds(newFeeds)
    rebuildTrayMenu()

    // Initial OPML sync is deliberately silent and throttled. Imported feeds
    // often contain a historical backlog that should not become hundreds of
    // desktop notifications or parallel image downloads.
    if (newFeeds.length > 0) {
      void polling
        .pollFeeds(newFeeds, undefined, { suppressNotifications: true, concurrency: 2 })
        .catch((error) => console.error('[OPML] Initial sync failed:', error))
    }

    return { added: newFeeds.length, total: imported.feeds.length }
  })

  ipcMain.handle('opml:export', async (event) => {
    const win = event.sender ? BrowserWindow.fromWebContents(event.sender) : null
    const result = await dialog.showSaveDialog(win!, {
      defaultPath: 'cyberfeeds-export.opml',
      filters: [{ name: 'OPML', extensions: ['opml'] }]
    })
    if (result.canceled || !result.filePath) return { canceled: true }

    const feeds = db.getFeeds()
    const folders = db.getFolders()
    const xml = exportOpml(feeds, folders)
    fs.writeFileSync(result.filePath, xml, 'utf-8')
    return { ok: true, path: result.filePath }
  })

  // ─── Shell ────────────────────────────────────────────────────────────────

  ipcMain.handle('shell:openExternal', async (_, url: string) => {
    return openInConfiguredBrowser(url)
  })

  ipcMain.handle('app:detectBrowsers', async () => {
    return detectInstalledBrowsers()
  })

  ipcMain.handle('app:pickBrowser', async () => {
    const win = BrowserWindow.getAllWindows()[0]
    const t = dialogText()
    const result = await dialog.showOpenDialog(win!, {
      title: t.selectBrowser,
      filters: [
        { name: t.executables, extensions: ['exe'] },
        { name: t.allFiles, extensions: ['*'] }
      ],
      properties: ['openFile']
    })
    if (result.canceled || !result.filePaths[0]) return null
    return result.filePaths[0]
  })

  // ─── Displays ─────────────────────────────────────────────────────────────

  ipcMain.handle('displays:getAll', () => {
    const primaryId = screen.getPrimaryDisplay().id
    const all = screen.getAllDisplays()

    // Sort: primary first, rest in original order
    const sorted = [
      ...all.filter((d) => d.id === primaryId),
      ...all.filter((d) => d.id !== primaryId)
    ]

    // The display name is built in the renderer from the catalog, so it follows
    // the interface language instead of being fixed to English here.
    return sorted.map((d, i) => ({
      id: d.id,
      index: i + 1,
      isPrimary: d.id === primaryId,
      bounds: d.bounds,
      workArea: d.workArea
    }))
  })

  // ─── App ──────────────────────────────────────────────────────────────────

  ipcMain.handle('app:getVersions', () => ({
    app: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    platform: process.platform,
    arch: process.arch,
    osRelease: os.release(),
    osType: os.type(),
    isPortable: Boolean(process.env.PORTABLE_EXECUTABLE_DIR)
  }))

  ipcMain.handle('app:openDataFolder', () => {
    shell.openPath(app.getPath('userData'))
  })

  ipcMain.handle('app:scanFeeds', async () => {
    const feeds = db.getFeeds()
    const results: Array<{ id: string; title: string; status: 'ok' | 'error'; error?: string }> = []

    for (const feed of feeds) {
      try {
        await robustParse(feed.url)
        results.push({ id: feed.id, title: feed.title, status: 'ok' })
      } catch (err) {
        results.push({ id: feed.id, title: feed.title, status: 'error', error: String(err) })
      }
    }
    return results
  })

  ipcMain.handle('app:cleanup', (_, days?: number, scope?: import('./types').CleanupScope) => {
    const settings = db.getSettings()
    const effectiveDays =
      typeof days === 'number' && days > 0 ? days : settings.cleanupReadDays || 30
    const effectiveScope = scope || settings.cleanupScope || 'all'
    const result = db.cleanupOldArticles(effectiveDays, effectiveScope)
    rebuildTrayMenu()
    return { ok: true, ...result }
  })

  ipcMain.handle('articles:exportPdf', async (event, payload: unknown) => {
    if (!payload || typeof payload !== 'object') return { error: 'Invalid article data' }
    const article = payload as Record<string, unknown>
    if (
      typeof article.title !== 'string' ||
      typeof article.link !== 'string' ||
      typeof article.dateText !== 'string' ||
      typeof article.contentHtml !== 'string' ||
      typeof article.language !== 'string' ||
      (article.feedTitle !== undefined && typeof article.feedTitle !== 'string') ||
      (article.author !== undefined && typeof article.author !== 'string')
    ) {
      return { error: 'Invalid article data' }
    }

    const win = event.sender ? BrowserWindow.fromWebContents(event.sender) : null
    const t = dialogText()
    const result = await dialog.showSaveDialog(win!, {
      title: t.exportArticlePdf,
      defaultPath: sanitizePdfFileName(article.title),
      filters: [{ name: t.pdfFiles, extensions: ['pdf'] }]
    })
    if (result.canceled || !result.filePath) return { canceled: true }

    const filePath = result.filePath.toLowerCase().endsWith('.pdf')
      ? result.filePath
      : `${result.filePath}.pdf`
    const language = resolveLanguage(
      typeof article.language === 'string' && article.language
        ? article.language
        : db.getSettings().language
    )
    const labels = getTranslations(language).mainProcess.articlePdf

    try {
      await renderArticlePdf(
        {
          title: article.title,
          link: article.link,
          feedTitle: article.feedTitle as string | undefined,
          author: article.author as string | undefined,
          dateText: article.dateText,
          contentHtml: article.contentHtml,
          language
        },
        labels,
        filePath
      )
      return { ok: true }
    } catch (error) {
      console.error('[ArticlePDF] Export failed:', error)
      return { error: error instanceof Error ? error.message : String(error) }
    }
  })

  ipcMain.handle('app:exportBackup', async (event) => {
    const win = event.sender ? BrowserWindow.fromWebContents(event.sender) : null
    const result = await dialog.showSaveDialog(win!, {
      title: dialogText().exportBackup,
      defaultPath: 'cyberfeeds-backup.json',
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })
    if (result.canceled || !result.filePath) return { canceled: true }
    const data = db.getBackupData()
    writeFileAtomicSync(result.filePath, JSON.stringify(data, null, 2))
    return { ok: true }
  })

  ipcMain.handle('app:importBackup', async (event) => {
    const win = event.sender ? BrowserWindow.fromWebContents(event.sender) : null
    const result = await dialog.showOpenDialog(win!, {
      title: dialogText().importBackup,
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile']
    })
    if (result.canceled || !result.filePaths[0]) return { canceled: true }
    try {
      const content = fs.readFileSync(result.filePaths[0], 'utf-8')
      const data = JSON.parse(content)
      db.restoreBackupData(data)
      return { ok: true }
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) }
    }
  })

  // ─── Auto Backup ──────────────────────────────────────────────────────────
  ipcMain.handle('autoBackup:runNow', async () => {
    return await performAutoBackup('manual-trigger')
  })

  ipcMain.handle('autoBackup:list', async () => {
    return await listAutoBackups()
  })

  ipcMain.handle('autoBackup:pickFolder', async (event) => {
    const win = event.sender ? BrowserWindow.fromWebContents(event.sender) : null
    const result = await dialog.showOpenDialog(win!, {
      title: dialogText().selectBackupFolder,
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  ipcMain.handle('autoBackup:openFolder', async () => {
    const dir = getResolvedBackupDirectory()
    await shell.openPath(dir)
    return { ok: true, path: dir }
  })

  ipcMain.handle('autoBackup:restore', async (_, filePath: string) => {
    return await restoreAutoBackup(filePath)
  })

  ipcMain.handle('autoBackup:delete', async (_, filePath: string) => {
    return await deleteAutoBackup(filePath)
  })

  // ─── Sound File Picker ───────────────────────────────────────────────────
  ipcMain.handle('notifications:pickSoundFile', async () => {
    const { BrowserWindow } = await import('electron')
    const win = BrowserWindow.getFocusedWindow()
    const t = dialogText()
    const result = await dialog.showOpenDialog(win!, {
      title: t.selectNotificationSound,
      filters: [{ name: t.audioFiles, extensions: ['wav', 'mp3', 'ogg'] }],
      properties: ['openFile']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  // ─── Clipboard: copy image to clipboard ─────────────────────────────────

  // Guarded network fallback: resolves DNS once, rejects private targets and
  // checks every redirect hop before decoding the image.
  async function fetchImageToClipboard(imageUrl: string): Promise<{ ok: boolean; error?: string }> {
    let parsed: URL
    try {
      parsed = new URL(imageUrl)
    } catch {
      return { ok: false, error: 'blocked-url' }
    }
    if (!isPublicHttpUrl(parsed)) {
      return { ok: false, error: 'blocked-url' }
    }
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8000)
    try {
      const res = await safeFetch(
        imageUrl,
        {
          signal: controller.signal,
          headers: { Accept: 'image/*' }
        },
        { maxBytes: 25 * 1024 * 1024 }
      )
      if (!res.ok) return { ok: false, error: `http-${res.status}` }
      const buf = Buffer.from(await res.arrayBuffer())
      const image = nativeImage.createFromBuffer(buf)
      if (image.isEmpty()) return { ok: false, error: 'empty-image' }
      clipboard.writeImage(image)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: String(err) }
    } finally {
      clearTimeout(timeout)
    }
  }

  // Fast path: Chromium copyImageAt copies the original decoded image at a
  // viewport point (same as Chrome's "Copy Image") — no re-download.
  function copyImageAtPoint(
    wc: WebContents,
    x: number,
    y: number
  ): { ok: boolean; error?: string } {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return { ok: false, error: 'bad-point' }
    wc.copyImageAt(Math.round(x), Math.round(y))
    return { ok: true }
  }

  // Prefer a loaded <img> in `scopeSelector`, else session-cached fetch.
  async function copyImageFromPage(
    wc: WebContents,
    imageUrl: string,
    scopeSelector?: string
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const point = await wc.executeJavaScript(
        `(() => {
          const url = ${JSON.stringify(imageUrl)};
          const root = ${scopeSelector ? `document.querySelector(${JSON.stringify(scopeSelector)}) || document` : 'document'};
          const imgs = root.querySelectorAll('img');
          for (const img of imgs) {
            if (img.src !== url && img.currentSrc !== url) continue;
            if (!img.complete || img.naturalWidth === 0) continue;
            const r = img.getBoundingClientRect();
            if (r.width < 2 || r.height < 2) continue;
            return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
          }
          return null;
        })()`
      )
      if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
        return copyImageAtPoint(wc, point.x, point.y)
      }
    } catch (err) {
      console.error('[CopyImage] DOM lookup failed:', err)
    }
    return fetchImageToClipboard(imageUrl)
  }

  ipcMain.handle('clipboard:copyImage', async (_, imageUrl?: string | null) => {
    if (!imageUrl || typeof imageUrl !== 'string') {
      return { ok: false, error: 'no-image' }
    }
    return fetchImageToClipboard(imageUrl)
  })

  ipcMain.handle('clipboard:copyImageAt', (event, x: number, y: number) => {
    return copyImageAtPoint(event.sender, x, y)
  })

  // Accept raw image bytes from the renderer (already fetched via browser cache)
  ipcMain.handle('clipboard:writeImageBuffer', async (_, buffer: ArrayBuffer) => {
    try {
      const buf = Buffer.from(buffer)
      const image = nativeImage.createFromBuffer(buf)
      if (image.isEmpty()) return { ok: false, error: 'empty-image' }
      clipboard.writeImage(image)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: String(err) }
    }
  })

  // ─── Native Context Menu ─────────────────────────────────────────────────
  const menuIconCache = new Map<string, Electron.NativeImage>()

  function getMenuIcon(name: string): Electron.NativeImage | undefined {
    if (menuIconCache.has(name)) return menuIconCache.get(name)
    const filename = name.endsWith('.png') ? name : `${name}.png`
    const candidates = [
      path.join(__dirname, '../../resources/menu-icons', filename),
      path.join(app.getAppPath(), 'resources/menu-icons', filename),
      path.join(process.resourcesPath, 'resources/menu-icons', filename),
      path.join(process.resourcesPath, 'app.asar.unpacked/resources/menu-icons', filename)
    ]
    for (const candidate of candidates) {
      try {
        if (fs.existsSync(candidate)) {
          const img = nativeImage.createFromPath(candidate)
          if (!img.isEmpty()) {
            menuIconCache.set(name, img)
            return img
          }
        }
      } catch {
        /* ignore */
      }
    }
    return undefined
  }

  ipcMain.handle('textEdit:hasClipboardText', () => clipboard.readText().length > 0)
  ipcMain.on('textEdit:command', (event, command: TextEditCommand) => {
    if (command !== 'undo' && command !== 'redo' && textEditCommands.includes(command)) {
      event.sender[command]()
    }
  })

  ipcMain.handle(
    'showReadOnlyContextMenu',
    (event, linkUrl?: string, selectedText?: string, imageUrl?: string, titleText?: string) => {
      const t = getTranslations(db.getSettings().language).mainProcess.webviewCtx
      const wc = event.sender
      const template: MenuItemConstructorOptions[] = []
      const query = typeof selectedText === 'string' ? selectedText.trim() : ''
      const hasSelection = query.length > 0
      const title = typeof titleText === 'string' ? titleText.trim() : ''

      if (title) {
        template.push({
          label: t.copyTitle,
          icon: getMenuIcon('copy-title'),
          click: () => {
            clipboard.writeText(title)
          }
        })
      }

      if (linkUrl) {
        if (template.length > 0) template.push({ type: 'separator' })
        template.push(
          {
            label: t.openLink,
            icon: getMenuIcon('open-link'),
            click: () => openInConfiguredBrowser(linkUrl)
          },
          {
            label: t.copyLinkAddress,
            icon: getMenuIcon('copy-link'),
            click: () => {
              clipboard.writeText(linkUrl)
            }
          }
        )

        if (hasSelection) {
          template.push(
            { type: 'separator' },
            { role: 'copy', label: t.copy, icon: getMenuIcon('copy') }
          )
        }
      } else if (hasSelection) {
        template.push({ role: 'copy', label: t.copy, icon: getMenuIcon('copy') })
      }

      if (hasSelection) {
        template.push({
          label: t.searchGoogle,
          icon: getMenuIcon('search-google'),
          click: () => {
            const q = encodeURIComponent(query.slice(0, 500))
            openInConfiguredBrowser(`https://www.google.com/search?q=${q}`)
          }
        })
      }

      // "Copy image" option when right-clicking on an <img>
      if (imageUrl) {
        if (template.length > 0) template.push({ type: 'separator' })
        template.push({
          label: t.copyImage,
          icon: getMenuIcon('copy-image'),
          click: () => {
            copyImageFromPage(wc, imageUrl, '.viewer-content').catch((err) =>
              console.error('[CopyImage] Failed:', err)
            )
          }
        })
      }

      if (template.length > 0) {
        template.push({ type: 'separator' })
      }

      template.push({ role: 'selectAll', label: t.selectAll, icon: getMenuIcon('select-all') })
      const menu = Menu.buildFromTemplate(template)
      menu.popup()
    }
  )

  // ─── Keyboard Shortcuts ─────────────────────────────────────────────────────

  ipcMain.handle('shortcuts:update', (_, shortcuts) => {
    if (!shortcuts || typeof shortcuts !== 'object') {
      return { ok: false, error: 'Invalid payload' }
    }
    const settings = db.getSettings()
    db.saveSettings({ ...settings, shortcuts: normalizeShortcuts(shortcuts) })
    rebuildTrayMenu()
    rebuildGlobalShortcuts()
    return { ok: true }
  })

  ipcMain.handle('shortcuts:reset', () => {
    // Always read latest settings from DB; do not rely on cached defaults.
    const settings = db.getSettings()

    // Explicit reset payload to guarantee expected defaults even if the
    // main-process build has stale DEFAULT_SETTINGS cached.
    const RESET_SHORTCUTS = {
      showHide: { enabled: true, accelerator: 'Alt+Shift+R', global: true },
      notifications: { enabled: false, accelerator: '', global: true },
      settings: { enabled: false, accelerator: '', global: true },
      fetch: { enabled: false, accelerator: '', global: true }
    }

    // Overwrite shortcuts deterministically (avoid depending on current DB value shape/merge).
    // Also spreads DEFAULT_SETTINGS to guarantee we keep the rest of the app settings intact.
    db.saveSettings({
      ...DEFAULT_SETTINGS,
      ...settings,
      shortcuts: RESET_SHORTCUTS
    })

    rebuildTrayMenu()
    rebuildGlobalShortcuts()
    return { ok: true, shortcuts: RESET_SHORTCUTS }
  })

  // ─── Text Translation ───────────────────────────────────────────────────────

  ipcMain.handle('text:translate', async (_, text: string, targetLang = DEFAULT_LANGUAGE) => {
    if (!text || typeof text !== 'string') return null
    const trimmed = text.trim().slice(0, 500)
    if (!trimmed) return null

    // Translation is a service round trip, not UI text: the target is the bare
    // language code the selection toolbar passes, limited to what the machine
    // translation endpoints support.
    const tl = isSupportedLanguage(targetLang) ? resolveLanguage(targetLang) : DEFAULT_LANGUAGE

    // 1. Google Translate client endpoint (dict-chrome-ex)
    try {
      const googleUrl = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(trimmed)}`
      const resp = await fetch(googleUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
        },
        signal: AbortSignal.timeout(8000)
      })
      if (resp.ok) {
        const data = await resp.json()
        if (Array.isArray(data) && Array.isArray(data[0]) && typeof data[0][0] === 'string') {
          const translated = data
            .map((item) => (Array.isArray(item) && typeof item[0] === 'string' ? item[0] : ''))
            .join('')
          const src = String(data[0][1] || 'auto').toLowerCase()
          if (src === tl) {
            // The endpoint echoed back the target we asked for, so the text is
            // already in that language; retry with another shipped language
            // before giving up.
            const alternateTl = alternateLanguage(tl)
            const altUrl = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=${encodeURIComponent(alternateTl)}&q=${encodeURIComponent(trimmed)}`
            const altResp = await fetch(altUrl, {
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
              },
              signal: AbortSignal.timeout(8000)
            })
            if (altResp.ok) {
              const altData = await altResp.json()
              if (
                Array.isArray(altData) &&
                Array.isArray(altData[0]) &&
                typeof altData[0][0] === 'string'
              ) {
                const altTranslated = altData
                  .map((item) =>
                    Array.isArray(item) && typeof item[0] === 'string' ? item[0] : ''
                  )
                  .join('')
                return {
                  translation: altTranslated,
                  sourceLang: src,
                  targetLang: alternateTl
                }
              }
            }
          }
          return {
            translation: translated,
            sourceLang: src,
            targetLang: tl
          }
        }
      }
    } catch (err) {
      console.warn('[Translate] Google translate client failed:', err)
    }

    // 2. Fallback to MyMemory translation API
    try {
      const fallbackSource = alternateLanguage(tl)
      const myMemoryUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(trimmed)}&langpair=${fallbackSource}|${encodeURIComponent(tl)}`
      const resp = await fetch(myMemoryUrl, { signal: AbortSignal.timeout(8000) })
      if (resp.ok) {
        const data = await resp.json()
        const status = Number(data?.responseStatus)
        if (status === 200 && data?.responseData?.translatedText) {
          return {
            translation: String(data.responseData.translatedText),
            sourceLang: fallbackSource,
            targetLang: tl
          }
        }
      }
    } catch (err) {
      console.warn('[Translate] MyMemory fallback failed:', err)
    }

    return null
  })

  // ─── System / User Info ───────────────────────────────────────────────────
  ipcMain.handle('system:getUserInfo', () => {
    try {
      const username = os.userInfo().username || process.env.USERNAME || process.env.USER || ''
      return { username }
    } catch {
      return { username: process.env.USERNAME || process.env.USER || '' }
    }
  })
}

function detectInstalledBrowsers(): import('../shared/types').DetectedBrowser[] {
  const platform = process.platform
  const found: import('../shared/types').DetectedBrowser[] = []

  if (platform === 'win32') {
    const progFiles = process.env['ProgramFiles'] || 'C:\\Program Files'
    const progFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'
    const localAppData = process.env['LOCALAPPDATA'] || ''

    const candidates: Array<{ id: string; name: string; paths: string[] }> = [
      {
        id: 'firefox',
        name: 'Mozilla Firefox',
        paths: [
          path.join(progFiles, 'Mozilla Firefox', 'firefox.exe'),
          path.join(progFilesX86, 'Mozilla Firefox', 'firefox.exe'),
          localAppData ? path.join(localAppData, 'Mozilla Firefox', 'firefox.exe') : ''
        ]
      },
      {
        id: 'chrome',
        name: 'Google Chrome',
        paths: [
          path.join(progFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(progFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
          localAppData
            ? path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe')
            : ''
        ]
      },
      {
        id: 'edge',
        name: 'Microsoft Edge',
        paths: [
          path.join(progFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
          path.join(progFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
        ]
      },
      {
        id: 'brave',
        name: 'Brave',
        paths: [
          path.join(progFiles, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
          localAppData
            ? path.join(localAppData, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe')
            : ''
        ]
      },
      {
        id: 'zen',
        name: 'Zen Browser',
        paths: [
          path.join(progFiles, 'Zen Browser', 'zen.exe'),
          localAppData ? path.join(localAppData, 'Zen Browser', 'zen.exe') : ''
        ]
      },
      {
        id: 'vivaldi',
        name: 'Vivaldi',
        paths: [
          localAppData ? path.join(localAppData, 'Vivaldi', 'Application', 'vivaldi.exe') : '',
          path.join(progFiles, 'Vivaldi', 'Application', 'vivaldi.exe')
        ]
      },
      {
        id: 'opera-gx',
        name: 'Opera GX',
        paths: [localAppData ? path.join(localAppData, 'Programs', 'Opera GX', 'launcher.exe') : '']
      },
      {
        id: 'opera',
        name: 'Opera',
        paths: [
          localAppData ? path.join(localAppData, 'Programs', 'Opera', 'launcher.exe') : '',
          path.join(progFiles, 'Opera', 'launcher.exe')
        ]
      },
      {
        id: 'floorp',
        name: 'Floorp',
        paths: [
          path.join(progFiles, 'Ablaze Floorp', 'floorp.exe'),
          path.join(progFilesX86, 'Ablaze Floorp', 'floorp.exe'),
          localAppData ? path.join(localAppData, 'Floorp', 'floorp.exe') : ''
        ]
      },
      {
        id: 'waterfox',
        name: 'Waterfox',
        paths: [
          path.join(progFiles, 'Waterfox', 'waterfox.exe'),
          localAppData ? path.join(localAppData, 'Waterfox', 'waterfox.exe') : ''
        ]
      },
      {
        id: 'librewolf',
        name: 'LibreWolf',
        paths: [
          path.join(progFiles, 'LibreWolf', 'librewolf.exe'),
          localAppData ? path.join(localAppData, 'LibreWolf', 'librewolf.exe') : ''
        ]
      },
      {
        id: 'thorium',
        name: 'Thorium',
        paths: [
          localAppData ? path.join(localAppData, 'Thorium', 'Application', 'thorium.exe') : '',
          path.join(progFiles, 'Thorium', 'Application', 'thorium.exe')
        ]
      },
      {
        id: 'arc',
        name: 'Arc',
        paths: [
          localAppData ? path.join(localAppData, 'Arc', 'Arc.exe') : '',
          localAppData ? path.join(localAppData, 'Programs', 'Arc', 'Arc.exe') : ''
        ]
      }
    ]

    for (const c of candidates) {
      for (const p of c.paths) {
        if (p && fs.existsSync(p)) {
          found.push({ id: c.id, name: c.name, path: p })
          break
        }
      }
    }
  } else if (platform === 'darwin') {
    const candidates = [
      { id: 'safari', name: 'Safari', path: '/Applications/Safari.app' },
      { id: 'firefox', name: 'Mozilla Firefox', path: '/Applications/Firefox.app' },
      { id: 'chrome', name: 'Google Chrome', path: '/Applications/Google Chrome.app' },
      { id: 'brave', name: 'Brave', path: '/Applications/Brave Browser.app' },
      { id: 'edge', name: 'Microsoft Edge', path: '/Applications/Microsoft Edge.app' },
      { id: 'arc', name: 'Arc', path: '/Applications/Arc.app' },
      { id: 'zen', name: 'Zen Browser', path: '/Applications/Zen Browser.app' },
      { id: 'vivaldi', name: 'Vivaldi', path: '/Applications/Vivaldi.app' },
      { id: 'opera', name: 'Opera', path: '/Applications/Opera.app' }
    ]
    for (const c of candidates) {
      if (fs.existsSync(c.path)) {
        found.push({ id: c.id, name: c.name, path: c.path })
      }
    }
  } else if (platform === 'linux') {
    const candidates = [
      { id: 'firefox', name: 'Mozilla Firefox', path: '/usr/bin/firefox' },
      { id: 'chrome', name: 'Google Chrome', path: '/usr/bin/google-chrome' },
      { id: 'chromium', name: 'Chromium', path: '/usr/bin/chromium' },
      { id: 'brave', name: 'Brave', path: '/usr/bin/brave-browser' },
      { id: 'edge', name: 'Microsoft Edge', path: '/usr/bin/microsoft-edge' }
    ]
    for (const c of candidates) {
      if (fs.existsSync(c.path)) {
        found.push({ id: c.id, name: c.name, path: c.path })
      }
    }
  }

  return found
}
