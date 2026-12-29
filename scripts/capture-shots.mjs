import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import { _electron as electron } from '@playwright/test'

const languageRegistry = JSON.parse(
  fs.readFileSync(new URL('../src/shared/languages.json', import.meta.url), 'utf8')
)
const themeRegistry = JSON.parse(
  fs.readFileSync(new URL('../src/shared/themes.json', import.meta.url), 'utf8')
)
const SUPPORTED_LANGS = languageRegistry.languages.map((language) => language.code)
const LANG_LABELS = Object.fromEntries(
  languageRegistry.languages.map((language) => [language.code, language.nativeName])
)
const THEMES = themeRegistry.themes

function parseArgs(argv) {
  const opts = {
    out: 'test-results/shots',
    langs: ['en', 'es'],
    themes: [...THEMES]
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

// Seeded content is localized per capture language (SUITE-CAPTURES: sample
// text must match the capture language, not just the chrome). Languages
// without an entry fall back to English rather than mixing partial sets.
const SEED_LOCALES = {
  en: {
    folders: ['Science & Arts', 'Design & Web', 'Technology'],
    feeds: [
      'CyberGems News',
      'Science Weekly',
      'Photo Friday',
      'Game Corner',
      'Design Weekly',
      'Code Review',
      'Indie Web',
      'Tech Daily',
      'Hardware Lab',
      'Security Brief',
      'DevOps Notes',
      'Open Source Journal'
    ],
    note: 'note',
    snippet: 'Snippet',
    searchTerm: 'weekly',
    featured: 'CyberGems Studio visual diary',
    featuredBody: '<p>Studio sample article.</p><p>Second paragraph.</p>'
  },
  es: {
    folders: ['Ciencia y arte', 'Diseño y web', 'Tecnología'],
    feeds: [
      'Noticias CyberGems',
      'Ciencia semanal',
      'Foto del viernes',
      'Rincón de juegos',
      'Diseño semanal',
      'Revista de código',
      'Web independiente',
      'Pulso tecnológico',
      'Laboratorio de hardware',
      'Resumen de seguridad',
      'Notas DevOps',
      'Revista de código abierto'
    ],
    note: 'nota',
    snippet: 'Fragmento',
    searchTerm: 'semanal',
    featured: 'Diario visual del estudio CyberGems',
    featuredBody: '<p>Artículo de muestra del estudio.</p><p>Segundo párrafo.</p>'
  }
}

/**
 * Fills the throwaway profile while the app is closed, following the
 * e2e-smoke pattern: the featured promise needs feeds with unread counts
 * and a hero image inside an article.
 */
function seedProfile(dataDir, heroDataUrl, lang, faviconDataUrls) {
  const seed = SEED_LOCALES[lang] || SEED_LOCALES.en
  const db = new Database(path.join(dataDir, 'CyberFeeds.db'))
  const now = Date.now()
  const insertFolder = db.prepare('INSERT INTO folders (id, name, sortOrder) VALUES (?, ?, ?)')
  seed.folders.forEach((name, i) => {
    insertFolder.run(`cf-folder-${i}`, name, i)
  })
  const insertFeed = db.prepare(
    'INSERT INTO feeds (id, title, url, link, folderId, icon, errorCount, disabled) VALUES (?, ?, ?, ?, ?, ?, 0, 0)'
  )
  seed.feeds.forEach((title, i) => {
    insertFeed.run(
      `cf-feed-${i}`,
      title,
      `https://example.com/feed-${i}.xml`,
      'https://example.com',
      `cf-folder-${Math.min(seed.folders.length - 1, Math.floor(i / 4))}`,
      faviconDataUrls?.[i] || null
    )
  })
  const insertArticle = db.prepare(
    'INSERT INTO articles (id, feedId, title, link, pubDate, content, snippet, guid, thumbnail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  )
  let n = 0
  seed.feeds.forEach((title, i) => {
    const count = i === 0 ? 3 : 2
    for (let k = 1; k <= count; k++) {
      n += 1
      const featured = i === 0 && k === 1
      insertArticle.run(
        `cf-article-${n}`,
        `cf-feed-${i}`,
        featured ? seed.featured : `${title} ${seed.note} ${k}`,
        `https://example.com/a/${n}`,
        now - n * 60_000,
        featured ? seed.featuredBody : `<p>Body ${n}</p>`,
        `${seed.snippet} ${n}`,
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

/**
 * Refuses to publish the Settings -> Appearance capture unless the dialog is
 * open on the Appearance tab, in the requested language, with the three theme
 * previews and the accent swatches rendered (SUITE-CAPTURES "Verify before
 * saving").
 */
async function assertSettingsAppearanceScene(page, lang, theme) {
  const localePath = path.resolve(
    import.meta.dirname,
    '..',
    'src',
    'shared',
    'locales',
    `${lang}.json`
  )
  const copy = JSON.parse(fs.readFileSync(localePath, 'utf8')).settings
  const state = await page.evaluate(() => {
    const panel = document.querySelector('.settings-panel[role="dialog"]')
    if (!panel) return { ok: false, why: 'the Settings dialog is not open' }
    return {
      ok: true,
      title: panel.querySelector('#settings-title')?.textContent?.trim() || '',
      activeTab:
        panel.querySelector('.settings-nav-btn.active .settings-nav-label')?.textContent?.trim() ||
        '',
      themeCount: panel.querySelectorAll('.theme-picker .theme-option[role="radio"]').length,
      activeTheme:
        panel
          .querySelector('.theme-picker .theme-option[aria-checked="true"] .theme-option-label')
          ?.textContent?.trim() || '',
      tintCount: panel.querySelectorAll('.tint-picker .tint-option[role="radio"]').length
    }
  })
  if (!state.ok) throw new Error(`Capture assertion failed: ${state.why}.`)
  if (state.title !== copy.title) {
    throw new Error(
      `Settings title failed for ${lang}: expected "${copy.title}", got "${state.title}"`
    )
  }
  const expectedTab = copy.tabs.appearance
  if (state.activeTab !== expectedTab) {
    throw new Error(
      `Settings tab failed for ${lang}: expected "${expectedTab}", got "${state.activeTab}"`
    )
  }
  const expectedTheme = copy.general.themes[theme]
  if (state.themeCount !== 3 || state.activeTheme !== expectedTheme) {
    throw new Error(
      `Theme picker failed for ${lang} (${theme}): ${state.themeCount} options, active "${state.activeTheme}", expected "${expectedTheme}"`
    )
  }
  if (state.tintCount < 10) {
    throw new Error(`Theme accent swatches missing for ${lang}: ${state.tintCount} rendered`)
  }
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
    const seed = SEED_LOCALES[lang] || SEED_LOCALES.en
    // Distinct colorful letter favicons per feed, drawn on canvas like the
    // hero (SUITE-CAPTURES asks for colorful vector favicons in the sidebar).
    const faviconDataUrls = await page.evaluate((titles) => {
      const palette = [
        '#58a6ff',
        '#3fb950',
        '#d29922',
        '#f0883e',
        '#bc8cff',
        '#39d353',
        '#e3b341',
        '#ff7b72',
        '#79c0ff',
        '#ffa657',
        '#a5d6ff',
        '#7ee787'
      ]
      return titles.map((title, i) => {
        const c = document.createElement('canvas')
        c.width = c.height = 64
        const ctx = c.getContext('2d')
        ctx.fillStyle = palette[i % palette.length]
        ctx.fillRect(0, 0, 64, 64)
        ctx.fillStyle = 'rgba(13, 17, 23, 0.9)'
        ctx.font = 'bold 34px sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText((title.charAt(0) || '?').toUpperCase(), 32, 34)
        return c.toDataURL('image/png')
      })
    }, seed.feeds)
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
    seedProfile(dataDir, heroDataUrl, lang, faviconDataUrls)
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

    // 2b. Welcome lounge before any article is selected (README welcome shot).
    await page.locator('.welcome-lounge').waitFor({ state: 'visible', timeout: 10000 })
    await capture(
      page,
      outDir,
      `welcome-${lang}-dark.png`,
      { lang, theme: 'dark', view: 'welcome' },
      manifest
    )

    // 2c. Sidebar feed search in action (wiki illustration): typing filters
    // feeds by title/URL and expands matching folders. Assert both sides of
    // the filter before saving pixels.
    await page.locator('.sidebar-search-input').fill(seed.searchTerm)
    await page.waitForTimeout(450)
    const searchState = await page.evaluate((term) => {
      const rows = Array.from(document.querySelectorAll('[data-feed-id]'))
      const visible = rows.filter((el) => el.getBoundingClientRect().width > 0)
      const smart = Array.from(document.querySelectorAll('.sidebar-item'))
      return {
        visibleCount: visible.length,
        totalCount: rows.length,
        allVisibleMatch: visible.every((el) =>
          (el.textContent || '').toLowerCase().includes(term.toLowerCase())
        ),
        smartHidden: !smart.some(
          (el) =>
            (el.textContent || '').includes('All Articles') ||
            (el.textContent || '').includes('artículos')
        )
      }
    }, seed.searchTerm)
    if (!(
      searchState.visibleCount >= 1 &&
      searchState.visibleCount < seed.feeds.length &&
      searchState.allVisibleMatch
    )) {
      throw new Error(
        `Feed search scene failed for ${lang}: ${JSON.stringify(searchState)} (term ${seed.searchTerm})`
      )
    }
    await capture(
      page,
      outDir,
      `feed-search-${lang}-dark.png`,
      { lang, theme: 'dark', view: 'feed-search' },
      manifest
    )
    await page.locator('.sidebar-search-clear').click()
    await page.waitForTimeout(300)

    for (const index of [0, 1, 2, 3]) {
      await rows.nth(index).click()
      await page.waitForTimeout(150)
    }
    await page.locator('.article-item', { hasText: seed.featured }).first().click()
    await page.waitForTimeout(450)

    // 3. Capture reader across requested themes + Settings -> Appearance on the first theme.
    for (const theme of opts.themes) {
      const themeIndex = THEMES.indexOf(theme)
      await openSettingsAppearance(page)
      await page.locator('.theme-picker .theme-option[role="radio"]').nth(themeIndex).click()
      await page.waitForTimeout(250)

      if (theme === opts.themes[0]) {
        await assertSettingsAppearanceScene(page, lang, theme)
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

      // Keyboard shortcuts sheet across every requested theme; the dark shot
      // is the wiki illustration. Verify the localized heading, search field
      // and group count before saving pixels.
      const localePath = path.resolve(
        import.meta.dirname,
        '..',
        'src',
        'shared',
        'locales',
        `${lang}.json`
      )
      const shortcutsCopy = JSON.parse(fs.readFileSync(localePath, 'utf8')).shortcutsSheet
      await page.keyboard.press('Control+/')
      const shortcutsModal = page.locator('.shortcuts-sheet[role="dialog"]')
      await shortcutsModal.waitFor({ state: 'visible', timeout: 8000 })
      const shortcutsTitle = (await shortcutsModal.locator('h2').first().textContent())?.trim()
      if (shortcutsTitle !== shortcutsCopy.title) {
        throw new Error(
          `Shortcuts sheet title failed for ${lang}: expected "${shortcutsCopy.title}", got "${shortcutsTitle}"`
        )
      }
      const searchPlaceholder = await shortcutsModal
        .locator('.shortcuts-sheet-search input')
        .getAttribute('placeholder')
      if (searchPlaceholder !== shortcutsCopy.searchPlaceholder) {
        throw new Error(
          `Shortcuts search placeholder failed for ${lang}: expected "${shortcutsCopy.searchPlaceholder}", got "${searchPlaceholder}"`
        )
      }
      const shortcutGroups = await shortcutsModal.locator('.shortcuts-sheet-group').count()
      if (shortcutGroups < 5) {
        throw new Error(
          `Shortcuts sheet shows only ${shortcutGroups} groups for ${lang} (${theme})`
        )
      }
      await capture(
        page,
        outDir,
        `shortcuts-modal-${lang}-${theme}.png`,
        { lang, theme, view: 'shortcuts-modal' },
        manifest
      )
      await page.keyboard.press('Escape')
      await shortcutsModal.waitFor({ state: 'hidden', timeout: 5000 })

      // Single-panel focus reader on the dark theme (README reader shot):
      // cycle three-panel -> two-panel -> one-panel, capture, then cycle
      // back through horizontal-split to three-panel for the next theme.
      if (theme === 'dark') {
        await page.keyboard.press('Control+l')
        await page.keyboard.press('Control+l')
        await page.waitForTimeout(450)
        await page.locator('.article-item').first().waitFor({ state: 'hidden', timeout: 10000 })
        await capture(
          page,
          outDir,
          `reader-focus-${lang}-dark.png`,
          { lang, theme, view: 'reader-focus' },
          manifest
        )
        await page.keyboard.press('Control+l')
        await page.keyboard.press('Control+l')
        await page.waitForTimeout(450)
      }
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
