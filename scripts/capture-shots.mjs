import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import { _electron as electron } from '@playwright/test'

const SUPPORTED_LANGS = ['en', 'es', 'de', 'fr', 'it', 'pt']
const LANG_LABELS = {
  en: 'English',
  es: 'Español',
  de: 'Deutsch',
  fr: 'Français',
  it: 'Italiano',
  pt: 'Português (Brasil)'
}
const THEMES = ['dark', 'grayscale', 'light']

function parseArgs(argv) {
  const opts = {
    out: 'test-results/shots',
    langs: ['en', 'es'],
    themes: ['dark', 'grayscale', 'light']
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--out' && argv[i + 1]) opts.out = argv[++i]
    else if (arg === '--langs' && argv[i + 1]) {
      opts.langs = argv[++i]
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter((s) => SUPPORTED_LANGS.includes(s))
    } else if (arg === '--themes' && argv[i + 1]) {
      opts.themes = argv[++i]
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter((s) => THEMES.includes(s))
    }
  }
  if (!opts.langs.length)
    throw new Error(`No valid languages specified. Supported: ${SUPPORTED_LANGS.join(', ')}`)
  if (!opts.themes.length)
    throw new Error(`No valid themes specified. Supported: ${THEMES.join(', ')}`)
  return opts
}

async function waitForMainWindow(app) {
  for (let attempt = 0; attempt < 100; attempt++) {
    for (const win of app.windows()) {
      const url = win.url()
      if (url.endsWith('/index.html') && !url.includes('/tray') && !url.includes('/notifier')) {
        await win.waitForLoadState('domcontentloaded')
        return win
      }
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  const page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  return page
}

async function configureBounds(app, width = 1280, height = 800) {
  await app.evaluate(
    ({ BrowserWindow }, dims) => {
      const win = BrowserWindow.getAllWindows().find((w) => {
        if (w.isDestroyed()) return false
        const url = w.webContents.getURL()
        return url.endsWith('/index.html') && !url.includes('/tray') && !url.includes('/notifier')
      })
      if (!win) return
      win.setSize(dims.width, dims.height)
      win.center()
      win.show()
    },
    { width, height }
  )
}

async function capture(page, outDir, filename, meta, manifest) {
  const target = path.join(outDir, filename)
  await page.waitForTimeout(250)
  await page.screenshot({ path: target })
  const stat = fs.statSync(target)
  manifest.push({ file: filename, ...meta, bytes: stat.size })
  console.log(`Captured ${filename} (${Math.round(stat.size / 1024)} KB)`)
}

const FEED_TITLES = [
  'CyberGems News',
  'Tech Daily',
  'Design Weekly',
  'Open Source Journal',
  'Science Weekly',
  'Photo Friday',
  'Code Review',
  'Game Corner',
  'Indie Web',
  'Hardware Lab',
  'Security Brief',
  'DevOps Notes'
]

/**
 * Fills the throwaway profile while the app is closed, following the
 * e2e-smoke pattern: the featured promise needs feeds with unread counts
 * and a hero image inside an article.
 */
function seedProfile(dataDir, heroDataUrl) {
  const db = new Database(path.join(dataDir, 'CyberFeeds.db'))
  const now = Date.now()
  const insertFeed = db.prepare(
    'INSERT INTO feeds (id, title, url, link, folderId, errorCount, disabled) VALUES (?, ?, ?, ?, ?, 0, 0)'
  )
  FEED_TITLES.forEach((title, i) => {
    insertFeed.run(
      `cf-feed-${i}`,
      title,
      `https://example.com/feed-${i}.xml`,
      'https://example.com',
      ''
    )
  })
  const insertArticle = db.prepare(
    'INSERT INTO articles (id, feedId, title, link, pubDate, content, snippet, guid, thumbnail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  )
  let n = 0
  FEED_TITLES.forEach((title, i) => {
    const count = i === 0 ? 3 : 2
    for (let k = 1; k <= count; k++) {
      n += 1
      const featured = i === 0 && k === 1
      insertArticle.run(
        `cf-article-${n}`,
        `cf-feed-${i}`,
        featured ? 'CyberGems Studio visual diary' : `${title} note ${k}`,
        `https://example.com/a/${n}`,
        now - n * 60_000,
        featured ? '<p>Studio sample article.</p><p>Second paragraph.</p>' : `<p>Body ${n}</p>`,
        `Snippet ${n}`,
        `cf-guid-${n}`,
        // The reader draws .reader-featured-image from the thumbnail column.
        featured ? heroDataUrl : null
      )
    }
  })
  db.close()
}

/**
 * Refuses to publish pixels whose content does not match the running app
 * (SUITE-CAPTURES "Verify before saving"): three panels, feeds with unread
 * counts, open reader tabs and the featured hero image.
 */
async function assertReaderScene(page) {
  const result = await page.evaluate(() => {
    const layout = document.querySelector('.app-layout')
    const sidebar = document.querySelector('.sidebar')
    const reader = document.querySelector('.article-reader-column')
    const feedRows = [...document.querySelectorAll('.sidebar-item')]
    const withBadge = feedRows.filter((e) => e.querySelector('.cyber-badge')).length
    const tabs = document.querySelectorAll('.article-tab[data-tab-id]').length
    const hero = document.querySelector('.reader-featured-image img')
    if (!layout || !sidebar || !reader)
      return { ok: false, why: 'the three-panel layout is missing' }
    if (feedRows.length < 8)
      return { ok: false, why: 'the feed sidebar shows fewer than eight items' }
    if (withBadge < 5) return { ok: false, why: 'the feed sidebar shows no unread counts' }
    if (tabs < 4) return { ok: false, why: 'fewer than four reader tabs are open' }
    if (!hero || !hero.complete || hero.naturalWidth === 0)
      return { ok: false, why: 'the featured article shows no hero image' }
    return { ok: true }
  })
  if (!result?.ok) throw new Error(`Capture assertion failed: ${result?.why || 'reader scene'}.`)
}

async function openSettingsAppearance(page) {
  await page.keyboard.press('Control+,')
  await page.locator('.settings-nav-btn').nth(1).waitFor({ state: 'visible' })
  await page.locator('.settings-nav-btn').nth(1).click()
  await page
    .locator('.theme-picker .theme-option[role="radio"]')
    .first()
    .waitFor({ state: 'visible' })
}

async function captureLang(lang, opts, outDir, manifest) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), `cyberfeeds-shots-${lang}-`))
  let app

  try {
    const env = { ...process.env, CYBERFEEDS_USER_DATA_DIR: dataDir }
    delete env.ELECTRON_RUN_AS_NODE

    app = await electron.launch({
      args: [path.resolve(import.meta.dirname, '..')],
      env
    })

    let page = await waitForMainWindow(app)
    await configureBounds(app, 1280, 800)

    // 1. Onboarding in target language + default theme.
    await page.locator('.onboarding-overlay').waitFor({ state: 'visible' })
    await page.locator('.onboarding-lang', { hasText: LANG_LABELS[lang] }).click()
    await page.locator('.onboarding-theme').nth(0).click()
    await capture(
      page,
      outDir,
      `onboarding-${lang}-dark.png`,
      { lang, theme: 'dark', view: 'onboarding' },
      manifest
    )

    // Skip wizard -> reloads into reader UI.
    await page.locator('.onboarding-skip').click()
    await page.locator('.onboarding-overlay').waitFor({ state: 'hidden' })
    await page
      .locator('button.btn.btn-ghost.btn-icon.no-drag')
      .first()
      .waitFor({ state: 'visible' })
    await page.waitForTimeout(450)

    // 2. Seed the library and relaunch: draw the hero image in-page, close
    // the app, write the feeds/articles, then reopen and open five reader
    // tabs with the featured article last so its tab is the active one.
    const heroDataUrl = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 640
      canvas.height = 360
      const ctx = canvas.getContext('2d')
      const grad = ctx.createLinearGradient(0, 0, 640, 360)
      grad.addColorStop(0, '#0ea5e9')
      grad.addColorStop(1, '#7c3aed')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, 640, 360)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
      ctx.font = 'bold 42px sans-serif'
      ctx.fillText('CyberGems', 40, 200)
      return canvas.toDataURL('image/png')
    })
    await app.close()
    app = null
    seedProfile(dataDir, heroDataUrl)
    app = await electron.launch({
      args: [path.resolve(import.meta.dirname, '..')],
      env
    })
    page = await waitForMainWindow(app)
    await configureBounds(app, 1280, 800)
    const overlay = page.locator('.onboarding-overlay')
    if (await overlay.isVisible().catch(() => false)) {
      await page.locator('.onboarding-skip').click()
      await overlay.waitFor({ state: 'hidden' })
    }
    await page
      .locator('button.btn.btn-ghost.btn-icon.no-drag')
      .first()
      .waitFor({ state: 'visible', timeout: 10000 })
    const rows = page.locator('.article-item[data-article-id]')
    await rows.nth(0).waitFor({ state: 'visible', timeout: 10000 })
    for (const index of [0, 1, 2, 3]) {
      await rows.nth(index).click()
      await page.waitForTimeout(150)
    }
    await page.locator('.article-item', { hasText: 'visual diary' }).first().click()
    await page.waitForTimeout(450)

    // 3. Capture reader across requested themes + Settings -> Appearance on the first theme.
    for (const theme of opts.themes) {
      const themeIndex = THEMES.indexOf(theme)
      await openSettingsAppearance(page)
      await page.locator('.theme-picker .theme-option[role="radio"]').nth(themeIndex).click()
      await page.waitForTimeout(250)

      if (theme === opts.themes[0]) {
        await capture(
          page,
          outDir,
          `settings-appearance-${lang}-${theme}.png`,
          { lang, theme, view: 'settings-appearance' },
          manifest
        )
      }

      await page.keyboard.press('Escape')
      await page.locator('.settings-nav-btn').first().waitFor({ state: 'hidden' })
      await assertReaderScene(page)
      await capture(
        page,
        outDir,
        `reader-${lang}-${theme}.png`,
        { lang, theme, view: 'reader' },
        manifest
      )
    }
  } finally {
    if (app) await app.close()
    fs.rmSync(dataDir, { recursive: true, force: true })
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const outDir = path.resolve(process.cwd(), opts.out)
  fs.mkdirSync(outDir, { recursive: true })

  const manifest = []
  for (const lang of opts.langs) {
    await captureLang(lang, opts, outDir, manifest)
  }

  fs.writeFileSync(
    path.join(outDir, 'manifest.json'),
    JSON.stringify(
      { app: 'CyberFeeds', generatedAt: new Date().toISOString(), shots: manifest },
      null,
      2
    )
  )
  console.log(`Done: ${manifest.length} screenshots written to ${outDir}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
