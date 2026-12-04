import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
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

    const page = await waitForMainWindow(app)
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

    // 2. Capture reader across requested themes + Settings -> Appearance on the first theme.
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
