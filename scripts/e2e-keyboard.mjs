// Keyboard-only end-to-end test for CyberFeeds (Electron + React).
//
// Drives the real built app over a throwaway profile with Playwright real key
// events and asserts final state: article-list arrow/Home/End selection with
// `m` read toggle and Enter-to-reader, Ctrl+Tab/Ctrl+Shift+Tab tab cycling
// and Ctrl+W close, Ctrl+F search focus/filter/clear, the article context
// menu opened with Shift+F10 (arrows, Escape focus return), Settings opened
// with Ctrl+, (Ctrl+F search, layered Escape, opener restore) and the
// New Folder modal completed and cancelled by keyboard, with the folder and
// the read flag proven in CyberFeeds.db. Mouse is used only to seed/open
// surfaces and position focus (setup); every asserted action below is a key.
//
// Requires a build: npm run build && npm run test:keyboard
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import { _electron as electron } from '@playwright/test'

const repo = path.resolve(import.meta.dirname, '..')
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberfeeds-keyboard-'))
const env = {
  ...process.env,
  CYBERFEEDS_USER_DATA_DIR: dataDir,
  CYBERFEEDS_TEST_IPC_COUNTS: '1'
}
delete env.ELECTRON_RUN_AS_NODE

async function launch() {
  const app = await electron.launch({ args: [repo], env })
  for (let attempt = 0; attempt < 100; attempt++) {
    for (const candidate of app.windows()) {
      const url = candidate.url()
      if (url.endsWith('/index.html') && !url.includes('/tray') && !url.includes('/notifier')) {
        await candidate.waitForLoadState('domcontentloaded')
        return { app, page: candidate }
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  await app.close()
  throw new Error('main window did not open')
}

function seedProfile() {
  const db = new Database(path.join(dataDir, 'CyberFeeds.db'))
  const now = Date.now()
  db.prepare(
    `INSERT INTO feeds (id, title, url, link, folderId, errorCount, disabled)
     VALUES (?, ?, ?, ?, ?, 0, 0)`
  ).run('kb-feed', 'Keyboard Feed', 'https://example.com/feed.xml', 'https://example.com', '')
  const insert = db.prepare(
    `INSERT INTO articles (id, feedId, title, link, pubDate, content, snippet, guid)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
  for (let i = 1; i <= 5; i++) {
    insert.run(
      `kb-article-${i}`,
      'kb-feed',
      `Keyboard article ${i}`,
      `https://example.com/${i}`,
      now - i * 60_000,
      `<p>Body ${i}</p>`,
      `Snippet ${i}`,
      `kb-guid-${i}`
    )
  }
  db.close()
}

async function waitForValue(page, fn, expected, label, timeoutMs = 15000) {
  const started = Date.now()
  let last
  for (;;) {
    last = await fn().catch(() => undefined)
    if (last === expected) return last
    if (Date.now() - started > timeoutMs) {
      throw new Error(
        `Timed out: ${label} (last=${JSON.stringify(last)}, expected=${JSON.stringify(expected)})`
      )
    }
    await page.waitForTimeout(150)
  }
}

const selectedArticleId = (page) =>
  page.evaluate(
    () => document.querySelector('.article-item.active')?.getAttribute('data-article-id') ?? null
  )

async function screenshotOnFailure(page) {
  try {
    const dir = path.join(repo, 'test-results')
    fs.mkdirSync(dir, { recursive: true })
    const file = path.join(dir, `keyboard-failure-${Date.now()}.png`)
    await page.screenshot({ path: file })
    console.error(`Failure screenshot: ${file}`)
  } catch {
    /* the original error is the report */
  }
}

try {
  // 1. First launch creates the profile; skip onboarding (setup click).
  const first = await launch()
  await first.page.locator('.onboarding-overlay').waitFor({ state: 'visible' })
  await first.page.locator('.onboarding-skip').click()
  await first.page.locator('.onboarding-overlay').waitFor({ state: 'hidden' })
  await first.app.close()

  seedProfile()

  // 2. Second launch over the seeded library.
  const { app, page } = await launch()
  try {
    await app.evaluate(({ BrowserWindow }) => {
      for (const win of BrowserWindow.getAllWindows()) {
        if (win.webContents.getURL().includes('/tray-pin')) win.close()
      }
    })

    // Scope the list to the seeded feed (setup click).
    await page.locator('.sidebar-item', { hasText: 'Keyboard Feed' }).click()
    const rows = page.locator('.article-item[data-article-id^="kb-article-"]')
    await rows.first().waitFor({ state: 'visible' })
    assert.equal(await rows.count(), 5, 'five seeded articles should be listed')

    // --- Article list: arrows/Home/End select, `m` toggles read, Enter reads ---
    await rows.first().focus()
    await page.keyboard.press('ArrowDown')
    await waitForValue(
      page,
      () => selectedArticleId(page),
      'kb-article-1',
      'ArrowDown selects first'
    )
    await page.keyboard.press('ArrowDown')
    await waitForValue(
      page,
      () => selectedArticleId(page),
      'kb-article-2',
      'ArrowDown selects second'
    )
    await page.keyboard.press('ArrowUp')
    await waitForValue(
      page,
      () => selectedArticleId(page),
      'kb-article-1',
      'ArrowUp selects previous'
    )
    await page.keyboard.press('End')
    await waitForValue(page, () => selectedArticleId(page), 'kb-article-5', 'End selects last')
    await page.keyboard.press('Home')
    await waitForValue(page, () => selectedArticleId(page), 'kb-article-1', 'Home selects first')
    console.log('[keyboard-e2e] article list arrows/Home/End moved selection')

    // `m` toggles read state; selecting already displayed article 1 in the
    // reader, so assert the flip in whichever direction it goes.
    const readBeforeM = await page.evaluate(
      () =>
        document
          .querySelector('.article-item[data-article-id="kb-article-1"]')
          ?.classList.contains('read') ?? false
    )
    await page.keyboard.press('m')
    await waitForValue(
      page,
      () =>
        page.evaluate(
          () =>
            document
              .querySelector('.article-item[data-article-id="kb-article-1"]')
              ?.classList.contains('read') ?? false
        ),
      !readBeforeM,
      '`m` toggles the selected article read state'
    )
    await page.keyboard.press('Enter')
    await waitForValue(
      page,
      () =>
        page.evaluate(() =>
          Boolean(
            document.activeElement &&
            document.activeElement.closest('.viewer-content, .reader-pane, .article-viewer')
          )
        ),
      true,
      'Enter moves focus into the reader'
    )
    console.log('[keyboard-e2e] `m` toggled read and Enter focused the reader')

    // --- Tabs: Ctrl+Tab / Ctrl+Shift+Tab cycle, Ctrl+W closes (setup clicks open tabs) ---
    // Article 1 is already displayed, so its click opens no tab; use 2, 3, 4.
    for (const index of [1, 2, 3]) await rows.nth(index).click()
    const tabs = page.locator('.article-tab[data-tab-id]')
    await tabs.first().waitFor({ state: 'visible' })
    assert.equal(await tabs.count(), 3, 'three tabs should be open')
    const activeTabTitle = () =>
      page.evaluate(
        () =>
          document
            .querySelector('[role="tab"][aria-selected="true"] .article-tab-title-text')
            ?.textContent?.trim() ?? null
      )
    assert.match(await activeTabTitle(), /article 4/, 'last opened tab should be active')
    await page.keyboard.press('Control+Tab')
    await waitForValue(page, activeTabTitle, 'Keyboard article 2', 'Ctrl+Tab cycles to first tab')
    await page.keyboard.press('Control+Shift+Tab')
    await waitForValue(page, activeTabTitle, 'Keyboard article 4', 'Ctrl+Shift+Tab cycles back')
    await page.keyboard.press('Control+w')
    await waitForValue(page, () => tabs.count(), 2, 'Ctrl+W closes the active tab')
    console.log('[keyboard-e2e] Ctrl+Tab/Ctrl+Shift+Tab cycled tabs and Ctrl+W closed one')
    await page.keyboard.press('Control+w')
    await page.keyboard.press('Control+w')
    await waitForValue(page, () => tabs.count(), 0, 'remaining tabs closed')

    // --- Search: Ctrl+F focuses, typing filters, clearing restores ---
    await rows.first().focus()
    await page.keyboard.press('Control+f')
    const searchInput = page.locator('input[data-article-search="true"]')
    const searchHandle = await searchInput.elementHandle()
    await waitForValue(
      page,
      () => page.evaluate((el) => document.activeElement === el, searchHandle),
      true,
      'Ctrl+F focuses the article search'
    )
    await page.keyboard.type('article 3', { delay: 30 })
    // Instant search filters as you type; Enter submits when it is off.
    const filtered = await rows.count().catch(() => -1)
    if (filtered !== 1) await page.keyboard.press('Enter')
    await waitForValue(page, () => rows.count(), 1, 'search filters to article 3')
    const filteredId = await rows.first().getAttribute('data-article-id')
    assert.equal(filteredId, 'kb-article-3', `search should keep article 3, got ${filteredId}`)
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Backspace')
    await page.keyboard.press('Enter')
    await waitForValue(page, () => rows.count(), 5, 'clearing the search restores all rows')
    console.log('[keyboard-e2e] Ctrl+F search filtered and cleared back to all rows')

    // --- Context menu by keyboard: Shift+F10 on a focused row ---
    const row2 = page.locator('.article-item[data-article-id="kb-article-2"]')
    await row2.focus()
    await page.keyboard.press('Shift+F10')
    const menu = page.locator('.ctx-menu')
    await menu.waitFor({ state: 'visible', timeout: 10000 })
    const menuTextBefore = await page.evaluate(
      () => document.activeElement?.textContent?.trim() ?? ''
    )
    assert.ok(menuTextBefore.length > 0, 'context menu should take focus on Shift+F10')
    await page.keyboard.press('ArrowDown')
    const menuTextAfter = await page.evaluate(
      () => document.activeElement?.textContent?.trim() ?? ''
    )
    assert.notEqual(menuTextAfter, menuTextBefore, 'ArrowDown should move menu focus')
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })
    await waitForValue(
      page,
      () => page.evaluate(() => document.activeElement?.getAttribute('data-article-id') ?? null),
      'kb-article-2',
      'focus returns to the row after Escape'
    )
    console.log('[keyboard-e2e] Shift+F10 menu navigated by keyboard and returned focus')

    // --- Settings: Ctrl+, opens, Ctrl+F search, layered Escape, opener restore ---
    const opener = page.locator('button.btn.btn-ghost.btn-icon.no-drag').first()
    await opener.focus()
    await page.keyboard.press('Control+,')
    const panel = page.locator('.settings-panel')
    await panel.waitFor({ state: 'visible' })
    await waitForValue(
      page,
      () =>
        page.evaluate(() =>
          Boolean(
            document.activeElement &&
            document.querySelector('.settings-panel')?.contains(document.activeElement)
          )
        ),
      true,
      'focus enters Settings on Ctrl+,'
    )
    await page.keyboard.press('Control+f')
    await waitForValue(
      page,
      () =>
        page.evaluate(
          () =>
            document.activeElement?.tagName === 'INPUT' &&
            Boolean(document.activeElement.closest('.settings-panel'))
        ),
      true,
      'Ctrl+F focuses the settings search'
    )
    await page.keyboard.type('general', { delay: 30 })
    await page.keyboard.press('Escape')
    await waitForValue(
      page,
      () =>
        page.evaluate(() => {
          const input = document.activeElement
          return Boolean(
            input instanceof HTMLInputElement &&
            input.value === '' &&
            input.closest('.settings-panel')
          )
        }),
      true,
      'first Escape clears the settings query'
    )
    await page.keyboard.press('Escape')
    await panel.waitFor({ state: 'hidden' })
    const openerHandle = await opener.elementHandle()
    await waitForValue(
      page,
      () => page.evaluate((el) => document.activeElement === el, openerHandle),
      true,
      'focus restored to the settings opener'
    )
    console.log('[keyboard-e2e] Settings search, layered Escape and opener restore verified')

    // --- New Folder modal: keyboard open, type + Enter creates, Escape cancels ---
    const newFolderBtn = page.getByRole('button', { name: 'New Folder' })
    await newFolderBtn.focus()
    await page.keyboard.press('Enter')
    const modal = page.locator('.modal[aria-labelledby="add-folder-title"]')
    await modal.waitFor({ state: 'visible' })
    const folderInput = modal.locator('input.form-input')
    await folderInput.focus()
    await page.keyboard.type('Keyboard Folder', { delay: 30 })
    await page.keyboard.press('Enter')
    await modal.waitFor({ state: 'hidden' })
    await page
      .locator('.folder-header, .sidebar-item', { hasText: 'Keyboard Folder' })
      .first()
      .waitFor({ state: 'visible' })
    console.log('[keyboard-e2e] New Folder created from the keyboard')

    await newFolderBtn.focus()
    await page.keyboard.press('Enter')
    await modal.waitFor({ state: 'visible' })
    await folderInput.focus()
    await page.keyboard.type('Keyboard Discard', { delay: 30 })
    await page.keyboard.press('Escape')
    await modal.waitFor({ state: 'hidden' })
    const newFolderHandle = await newFolderBtn.elementHandle()
    await waitForValue(
      page,
      () => page.evaluate((el) => document.activeElement === el, newFolderHandle),
      true,
      'focus restored to the New Folder button after Escape cancel'
    )
    console.log('[keyboard-e2e] Escape cancelled the folder modal without creating it')
  } catch (error) {
    await screenshotOnFailure(page)
    throw error
  } finally {
    await app.close().catch(() => {})
  }

  // Final state lives in the database, not only in the DOM.
  const db = new Database(path.join(dataDir, 'CyberFeeds.db'), { readonly: true })
  const folder = db.prepare('SELECT name FROM folders WHERE name = ?').get('Keyboard Folder')
  assert.ok(folder, 'Keyboard Folder should be persisted in folders')
  const discarded = db.prepare('SELECT name FROM folders WHERE name = ?').get('Keyboard Discard')
  assert.equal(discarded, undefined, 'cancelled folder must not be persisted')
  // Enter marks the selected article read; that is the persisted end state
  // regardless of which way the `m` toggle flipped it beforehand.
  const art1 = db.prepare('SELECT read FROM articles WHERE id = ?').get('kb-article-1')
  assert.equal(art1?.read, 1, 'article 1 should be read after Enter')
  db.close()

  console.log(
    'KEYBOARD PASS: list navigation, reader focus, tab cycling/close, search filter, Shift+F10 menu, Settings layered Escape/restore, folder create/cancel by keyboard'
  )
} catch (error) {
  console.error('KEYBOARD FAIL:', error?.stack || error?.message || error)
  process.exitCode = 1
} finally {
  // The app may still be releasing file handles right after close.
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      fs.rmSync(dataDir, { recursive: true, force: true })
      break
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
  }
}
