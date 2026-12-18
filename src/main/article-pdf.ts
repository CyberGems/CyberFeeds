import { BrowserWindow, type Session } from 'electron'
import { randomUUID } from 'crypto'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import type { ExportArticlePdfPayload } from '../shared/types'
import {
  buildPrintableArticleHtml,
  escapeHtml,
  type ArticlePdfLabels
} from './article-pdf-document'

const DOM_READY_TIMEOUT_MS = 15_000
const IMAGE_WAIT_TIMEOUT_MS = 10_000

// Runs inside the hidden, sandboxed print window. Broken or slow images are
// removed before printing so the PDF has no empty image frames.
const WAIT_FOR_IMAGES_SCRIPT = `(async () => {
  const timeout = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const images = Array.from(document.images)
  await Promise.race([
    Promise.all(images.map((img) => {
      if (img.complete) return Promise.resolve()
      return new Promise((resolve) => {
        img.addEventListener('load', resolve, { once: true })
        img.addEventListener('error', resolve, { once: true })
      })
    })),
    timeout(8000)
  ])
  const failed = []
  for (const img of images) {
    if (!img.complete || img.naturalWidth === 0) {
      failed.push({ src: img.src, complete: img.complete, naturalWidth: img.naturalWidth })
      const figure = img.closest('figure')
      img.remove()
      if (figure && !figure.querySelector('img') && !(figure.textContent || '').trim()) {
        figure.remove()
      }
    }
  }
  return failed
})()`

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })
}

/** Renders the printable article in an isolated hidden window and writes the PDF. */
export async function renderArticlePdf(
  article: ExportArticlePdfPayload,
  labels: ArticlePdfLabels,
  outputPath: string
): Promise<void> {
  const html = buildPrintableArticleHtml(article, labels)
  const tempFile = path.join(os.tmpdir(), `cyberfeeds-article-${randomUUID()}.html`)
  let win: BrowserWindow | null = null
  let printSession: Session | null = null

  try {
    await fs.writeFile(tempFile, html, { encoding: 'utf-8', mode: 0o600 })

    win = new BrowserWindow({
      show: false,
      width: 900,
      height: 1200,
      webPreferences: {
        sandbox: true,
        nodeIntegration: false,
        contextIsolation: true,
        webSecurity: true,
        javascript: true,
        backgroundThrottling: false,
        // In-memory session: remote images load without app cookies or cache.
        partition: `article-pdf-${randomUUID()}`
      }
    })

    printSession = win.webContents.session
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', (event) => event.preventDefault())

    const domReady = new Promise<void>((resolve, reject) => {
      win!.webContents.once('dom-ready', () => resolve())
      win!.webContents.once(
        'did-fail-load',
        (_event, errorCode, errorDescription, _url, isMainFrame) => {
          if (isMainFrame && errorCode !== -3) {
            reject(new Error(errorDescription || 'Could not load the printable article'))
          }
        }
      )
    })

    void win.loadFile(tempFile).catch((error) => {
      console.error('[ArticlePDF] Failed to load printable document:', error)
    })

    await withTimeout(domReady, DOM_READY_TIMEOUT_MS, 'The printable article took too long to load')
    if (win.isDestroyed()) throw new Error('The print window was closed unexpectedly')

    try {
      const failedImages = await withTimeout(
        win.webContents.executeJavaScript(WAIT_FOR_IMAGES_SCRIPT, true),
        IMAGE_WAIT_TIMEOUT_MS,
        'Timed out while waiting for article images'
      )
      if (Array.isArray(failedImages) && failedImages.length > 0) {
        console.warn('[ArticlePDF] Skipped images:', JSON.stringify(failedImages))
      }
    } catch (error) {
      console.warn('[ArticlePDF] Continuing without waiting for every image:', error)
    }

    if (win.isDestroyed()) throw new Error('The print window was closed unexpectedly')

    const footerTemplate =
      `<div style="box-sizing:border-box; width:100%; padding:0 0.6in; font-family:Arial,Helvetica,sans-serif; ` +
      `font-size:8px; color:#666666; text-align:center;">` +
      `${escapeHtml(labels.page)} <span class="pageNumber"></span> ` +
      `${escapeHtml(labels.of)} <span class="totalPages"></span></div>`

    const pdf = await win.webContents.printToPDF({
      pageSize: 'A4',
      landscape: false,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate,
      margins: { top: 0.6, bottom: 0.65, left: 0.6, right: 0.6 }
    })

    await fs.writeFile(outputPath, pdf)
  } finally {
    if (win && !win.isDestroyed()) win.destroy()
    if (printSession) {
      await Promise.all([
        printSession.clearStorageData().catch(() => {}),
        printSession.clearCache().catch(() => {})
      ])
    }
    await fs.unlink(tempFile).catch(() => {})
  }
}
