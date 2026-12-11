// End-to-end smoke over the real Electron app with Playwright.
//
// First launch creates a profile; the feed and its articles are seeded straight
// into its database; the second launch checks, with real browser events, the
// Settings focus behavior and the article context menu (roles, focus and arrow
// navigation).
//
// Requires a build: npm run build && npm run e2e
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import { _electron as electron } from '@playwright/test'

const repo = path.resolve(import.meta.dirname, '..')
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberfeeds-e2e-'))
const env = {
  ...process.env,
  CYBERFEEDS_USER_DATA_DIR: dataDir,
  // Enables the per-channel IPC counter the main process exposes for the e2e.
  CYBERFEEDS_TEST_IPC_COUNTS: '1'
}
delete env.ELECTRON_RUN_AS_NODE

async function launch() {
  const app = await electron.launch({ args: [repo], env })
  // firstWindow() can be the hidden tray window: pick the main renderer.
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
  ).run('e2e-feed', 'E2E Feed', 'https://example.com/feed.xml', 'https://example.com', '')

  // A second feed inside a folder, for the folder deletion check.
  db.prepare('INSERT INTO folders (id, name, sortOrder) VALUES (?, ?, 0)').run(
    'e2e-folder',
    'E2E Folder'
  )
  db.prepare(
    `INSERT INTO feeds (id, title, url, link, folderId, errorCount, disabled)
     VALUES (?, ?, ?, ?, ?, 0, 0)`
  ).run(
    'e2e-filed-feed',
    'E2E Filed Feed',
    'https://example.com/filed.xml',
    'https://example.com',
    'e2e-folder'
  )

  const insert = db.prepare(
    `INSERT INTO articles (id, feedId, title, link, pubDate, content, snippet, guid)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
  for (let i = 1; i <= 5; i++) {
    insert.run(
      `e2e-article-${i}`,
      'e2e-feed',
      `E2E article ${i}`,
      `https://example.com/${i}`,
      now - i * 60_000,
      `<p>Body ${i}</p>`,
      `Snippet ${i}`,
      `e2e-guid-${i}`
    )
  }
  for (let i = 1; i <= 3; i++) {
    insert.run(
      `e2e-filed-article-${i}`,
      'e2e-filed-feed',
      `E2E filed article ${i}`,
      `https://example.com/filed/${i}`,
      now - i * 60_000,
      `<p>Filed body ${i}</p>`,
      `Filed snippet ${i}`,
      `e2e-filed-guid-${i}`
    )
  }
  db.close()
}

const focusInside = (page, selector) =>
  page.evaluate((sel) => {
    const container = document.querySelector(sel)
    return Boolean(
      container && document.activeElement && container.contains(document.activeElement)
    )
  }, selector)

try {
  // 1. First launch: the app creates its profile and database.
  const first = await launch()
  await first.page.locator('.onboarding-overlay').waitFor({ state: 'visible' })
  await first.page.locator('.onboarding-skip').click()
  await first.page.locator('.onboarding-overlay').waitFor({ state: 'hidden' })
  await first.app.close()

  seedProfile()

  // 2. Second launch: real UI checks over the seeded library.
  const { app, page } = await launch()
  try {
    // The pin tip opens on a fresh profile and keeps reporting its size. Close
    // it so each per-action IPC window only contains the action itself.
    await app.evaluate(({ BrowserWindow }) => {
      for (const win of BrowserWindow.getAllWindows()) {
        if (win.webContents.getURL().includes('/tray-pin')) win.close()
      }
    })

    // The main process counts IPC calls per channel when the counter is on.
    // Every scripted action must touch each mutating channel at most once, and
    // the key channels are pinned to exactly one.
    const ipcCounts = () => app.evaluate(() => ({ ...(globalThis.__ipcCounts ?? {}) }))
    const countDelta = (countsBefore, countsAfter, channel) =>
      (countsAfter[channel] ?? 0) - (countsBefore[channel] ?? 0)
    // Read channels are noisy by nature (background count refreshes), so only
    // writes are held to the once-per-action rule.
    const isReadChannel = (channel) => /:(get|list|preview)/i.test(channel)
    // The tray tip reports its height whenever its state re-renders: that is
    // positioning plumbing driven by tray broadcasts, not a data write.
    const isPositioningChannel = (channel) => channel === 'trayPin:ready'
    const expectSingleAction = async (label, action) => {
      const before = await ipcCounts()
      await action()
      // Let trailing background refreshes land inside this window.
      await page.waitForTimeout(150)
      const after = await ipcCounts()
      for (const channel of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (isReadChannel(channel) || isPositioningChannel(channel)) continue
        const delta = (after[channel] ?? 0) - (before[channel] ?? 0)
        assert.ok(delta <= 1, `${label}: ${channel} ran ${delta} times for one action`)
      }
      return { before, after }
    }

    // Settings is a dialog that traps focus and gives it back on close.
    const opener = page.locator('button.btn.btn-ghost.btn-icon.no-drag').first()
    await opener.focus()
    await page.keyboard.press('Control+,')
    const panel = page.locator('.settings-panel')
    await panel.waitFor({ state: 'visible' })
    assert.equal(await panel.getAttribute('role'), 'dialog')
    assert.equal(await panel.getAttribute('aria-modal'), 'true')
    assert.equal(await focusInside(page, '.settings-panel'), true, 'focus should enter Settings')
    for (let i = 0; i < 8; i++) await page.keyboard.press('Tab')
    assert.equal(await focusInside(page, '.settings-panel'), true, 'Tab should stay inside')
    const openerHandle = await opener.elementHandle()
    await page.locator('.settings-nav-close').click()
    await panel.waitFor({ state: 'hidden' })
    assert.equal(
      await page.evaluate((el) => document.activeElement === el, openerHandle),
      true,
      'closing should restore focus'
    )

    // The article context menu is a keyboard-navigable menu.
    await page.locator('.sidebar-item', { hasText: 'E2E Feed' }).click()
    const row = page.locator('.article-item').first()
    await row.waitFor({ state: 'visible' })
    await row.click({ button: 'right' })
    const menu = page.locator('.ctx-menu')
    await menu.waitFor({ state: 'visible' })
    const items = menu.locator('.ctx-item[role="menuitem"]')
    assert.ok((await items.count()) > 1, 'menu items should be menuitems')
    assert.equal(await focusInside(page, '.ctx-menu'), true, 'menu should take focus')

    const before = await page.evaluate(() => document.activeElement?.textContent)
    await page.keyboard.press('ArrowDown')
    const after = await page.evaluate(() => document.activeElement?.textContent)
    assert.notEqual(before, after, 'ArrowDown should move focus')

    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })

    // Article tabs: open three articles, move the active tab two positions,
    // then exercise "close other tabs" and "close tabs to the right".
    const articleRows = page.locator('.article-item')
    for (const index of [0, 1, 2]) await articleRows.nth(index).click()
    const tabs = page.locator('.article-tab[data-tab-id]')
    const tabTitles = tabs.locator('.article-tab-title-text')
    await tabTitles.first().waitFor({ state: 'visible' })
    assert.equal(await tabs.count(), 3, 'three tabs should be open')
    const [tabFirst, tabSecond, tabThird] = await tabTitles.allTextContents()

    // The tab strip reorders without any write: the invariant confirms a
    // single action does not fire anything twice.
    await expectSingleAction('reorder tab', async () => {
      await page.locator('.article-tab[aria-selected="true"]').focus()
      await page.keyboard.press('Shift+ArrowLeft')
      await page.keyboard.press('Shift+ArrowLeft')
    })
    assert.deepEqual(await tabTitles.allTextContents(), [tabThird, tabFirst, tabSecond])

    // "Close other tabs" from the middle tab keeps only that one.
    await tabs.nth(1).click({ button: 'right' })
    await page.getByRole('menuitem', { name: /^close other tabs$/i }).click()
    assert.equal(await tabs.count(), 1, 'only one tab should remain')

    // Reopen two and close the ones on the right of the first.
    await articleRows.nth(3).click()
    await articleRows.nth(4).click()
    assert.equal(await tabs.count(), 3, 'three tabs should be open again')
    await tabs.first().click({ button: 'right' })
    await page.getByRole('menuitem', { name: /^close tabs to the right$/i }).click()
    assert.equal(await tabs.count(), 1, 'tabs to the right should be closed')

    await page.locator('.article-item').first().click({ button: 'right' })
    await menu.waitFor({ state: 'visible' })
    const markAll = await expectSingleAction('mark all as read', () =>
      page.getByRole('menuitem', { name: /mark all as read/i }).click()
    )
    assert.equal(
      countDelta(markAll.before, markAll.after, 'articles:markAllFilteredRead'),
      1,
      'mark all as read should run once'
    )
    await menu.waitFor({ state: 'hidden' })

    // Starring an article from its row button is also a single IPC call.
    const starRow = page.locator('.article-item').first()
    await starRow.hover()
    const star = await expectSingleAction('star article', () =>
      starRow.locator('.article-item-star').click()
    )
    assert.equal(
      countDelta(star.before, star.after, 'articles:star'),
      1,
      'starring should run once'
    )

    const dialog = page.locator('.confirm-dialog')
    const feedRow = page.locator('.sidebar-item', { hasText: 'E2E Feed' })
    const feedDelete = await expectSingleAction('delete feed', async () => {
      await feedRow.click({ button: 'right' })
      await page.getByRole('menuitem', { name: /delete feed/i }).click()
      await dialog.waitFor({ state: 'visible' })
      // Destructive confirmations start focus on Cancel, so activate the
      // confirm button explicitly instead of pressing Enter.
      await dialog.locator('.confirm-dialog-footer button').last().click()
      await dialog.waitFor({ state: 'hidden' })
      await feedRow.waitFor({ state: 'detached' })
    })
    assert.equal(
      countDelta(feedDelete.before, feedDelete.after, 'feeds:delete'),
      1,
      'deleteFeed should run once'
    )
    assert.equal(await page.locator('.article-item').count(), 0, 'its articles should be gone')

    // Deleting a folder keeps its feeds: they move to the unfiled group and
    // their articles stay. It confirms through the same dialog.
    const folderHeader = page.locator('.folder-header', { hasText: 'E2E Folder' })
    const folderDelete = await expectSingleAction('delete folder', async () => {
      await folderHeader.click({ button: 'right' })
      await page.getByRole('menuitem', { name: /delete folder/i }).click()
      await dialog.waitFor({ state: 'visible' })
      await dialog.locator('.confirm-dialog-footer button').last().click()
      await dialog.waitFor({ state: 'hidden' })
      await folderHeader.waitFor({ state: 'detached' })
    })
    assert.equal(
      countDelta(folderDelete.before, folderDelete.after, 'folders:delete'),
      1,
      'deleteFolder should run once'
    )
    await page.locator('.sidebar-item', { hasText: 'E2E Filed Feed' }).waitFor({ state: 'visible' })

    // Pausing a feed from its sidebar menu is a single write too. (The tray
    // menu itself cannot be opened from the e2e: it needs a click on the tray
    // icon.)
    const filedFeedRow = page.locator('.sidebar-item', { hasText: 'E2E Filed Feed' })
    const pause = await expectSingleAction('pause feed', async () => {
      await filedFeedRow.click({ button: 'right' })
      await page.getByRole('menuitem', { name: /pause feed/i }).click()
    })
    assert.equal(
      countDelta(pause.before, pause.after, 'feeds:togglePause'),
      1,
      'pausing should run once'
    )

    // Native file dialogs are stubbed in the main process, so the OPML import
    // also runs end to end from the sidebar button.
    const opmlPath = path.join(dataDir, 'import.opml')
    fs.writeFileSync(
      opmlPath,
      `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head><title>E2E import</title></head>
  <body>
    <outline text="Imported Feed" type="rss" xmlUrl="https://example.com/imported.xml" htmlUrl="https://example.com" />
  </body>
</opml>`
    )
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filePath] })
    }, opmlPath)
    const opmlImport = await expectSingleAction('import OPML', () =>
      page.getByRole('button', { name: 'Import OPML' }).click()
    )
    await page.locator('.sidebar-item', { hasText: 'Imported Feed' }).waitFor({ state: 'visible' })
    assert.equal(
      countDelta(opmlImport.before, opmlImport.after, 'opml:import'),
      1,
      'OPML import should run once'
    )

    // Restoring a backup runs from Settings through two dialogs and a reload.
    // The payload is a minimal valid backup, so the restore replaces the
    // library and the final database check can assert its exact contents.
    const backupPath = path.join(dataDir, 'restore.json')
    fs.writeFileSync(
      backupPath,
      JSON.stringify({
        version: 2,
        settings: {},
        folders: [],
        feeds: [
          {
            id: 'e2e-restored-feed',
            title: 'Restored Feed',
            url: 'https://example.com/restored.xml',
            link: 'https://example.com',
            folderId: '',
            errorCount: 0,
            disabled: false
          }
        ],
        starredArticles: [
          {
            id: 'e2e-restored-article',
            feedId: 'e2e-restored-feed',
            title: 'Restored article',
            link: 'https://example.com/restored',
            pubDate: 1700000000000,
            content: '<p>Restored</p>',
            snippet: 'Restored',
            read: 1,
            starred: 1,
            guid: 'e2e-restored-guid'
          }
        ]
      })
    )
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filePath] })
    }, backupPath)

    await page.keyboard.press('Control+,')
    await page.getByRole('button', { name: 'Backup & Data' }).click()
    const restore = await expectSingleAction('restore backup', async () => {
      await page.getByRole('button', { name: 'Import Backup' }).click()
      // 1. Confirm the overwrite, then 2. dismiss the success alert, which reloads.
      await dialog.waitFor({ state: 'visible' })
      await dialog.locator('.confirm-dialog-footer button').last().click()
      await dialog.waitFor({ state: 'visible' })
      await page.keyboard.press('Enter')
    })
    assert.equal(
      countDelta(restore.before, restore.after, 'app:importBackup'),
      1,
      'backup restore should run once'
    )
    await page.locator('.sidebar-item', { hasText: 'Restored Feed' }).waitFor({ state: 'visible' })

    console.log(
      'E2E PASS: launch, seeding, Settings focus trap/restore, context menu keyboard, tabs, feed/folder deletion, OPML import, backup restore'
    )
  } finally {
    await app.close()
  }

  // The database, not just the DOM, must reflect every step. The backup restore
  // came last, so the library is exactly what it contained.
  const db = new Database(path.join(dataDir, 'CyberFeeds.db'))
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM folders').get().c, 0)
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM feeds').get().c, 1)
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM articles').get().c, 1)
  db.close()
} finally {
  fs.rmSync(dataDir, { recursive: true, force: true })
}
