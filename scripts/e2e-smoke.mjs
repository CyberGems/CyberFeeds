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

const languageRegistry = JSON.parse(
  fs.readFileSync(path.join(repo, 'src', 'shared', 'languages.json'), 'utf8')
)
const themeRegistry = JSON.parse(
  fs.readFileSync(path.join(repo, 'src', 'shared', 'themes.json'), 'utf8')
)
const HELP_LANGUAGES = languageRegistry.languages.map((language) => language.code)
const HELP_THEMES = themeRegistry.themes
const MORE_HELP_KEYS = [
  'topBar.moreMenu.keyboardShortcuts',
  'topBar.moreMenu.docs',
  'topBar.moreMenu.faq',
  'topBar.moreMenu.changelog',
  'topBar.moreMenu.reportIssue',
  'about.copyDiagnostics',
  'githubStar.idle',
  'topBar.moreMenu.website',
  'topBar.moreMenu.keepVisibleInTray',
  'topBar.moreMenu.checkUpdates',
  'topBar.moreMenu.about'
]
const TRAY_HELP_KEYS = [
  'mainProcess.tray.shortcuts',
  'mainProcess.tray.docs',
  'mainProcess.tray.faq',
  'mainProcess.tray.changelog',
  'mainProcess.tray.issues',
  'about.copyDiagnostics',
  'githubStar.idle',
  'mainProcess.tray.website',
  'mainProcess.tray.donate',
  'mainProcess.tray.pinTray',
  'mainProcess.tray.checkUpdates',
  'mainProcess.tray.about'
]

function catalogValue(lang, dottedKey) {
  const catalog = JSON.parse(
    fs.readFileSync(path.join(repo, 'src', 'shared', 'locales', `${lang}.json`), 'utf8')
  )
  return dottedKey.split('.').reduce((node, part) => node[part], catalog)
}

/** Insert separators after the listed item indices (same slots in every language). */
function expectedHelpTokens(keys, separators) {
  const tokens = []
  keys.forEach((key, index) => {
    tokens.push(key)
    if (separators.includes(index)) tokens.push('sep')
  })
  return tokens
}

/**
 * Measure both Help menus in the real Electron windows across every shipped
 * language and theme. Row order, separators, labels, clipping and theme
 * surfaces are checked; the tray page is reloaded after each settings change
 * so its React snapshot reads the new language and theme from the main process.
 */
async function checkHelpMenus(app, page) {
  const tray = app.windows().find((win) => win.url().includes('/tray/index.html'))
  assert.ok(tray, 'the prewarmed tray window should exist')
  await tray.waitForLoadState('domcontentloaded')
  let settings = await page.evaluate(() => window.api.getSettings())
  const originalTheme = settings.theme || 'dark'

  for (const lang of HELP_LANGUAGES) {
    const moreSurfaces = new Set()
    const traySurfaces = new Set()
    for (const theme of HELP_THEMES) {
      const combo = `${lang}/${theme}`
      settings = { ...settings, language: lang, theme }
      await page.evaluate((next) => window.api.saveSettings(next), settings)
      await page.reload()
      await page.waitForLoadState('domcontentloaded')
      await page.locator('.topbar-menu-wrapper').waitFor({ state: 'visible' })
      await page.waitForFunction(
        ({ theme, moreLabel }) =>
          document.documentElement.dataset.theme === theme &&
          document
            .querySelector('.topbar-menu-wrapper button[aria-haspopup="menu"]')
            ?.getAttribute('aria-label') === moreLabel,
        { theme, moreLabel: catalogValue(lang, 'topBar.more') }
      )
      await tray.reload()
      await tray.waitForLoadState('domcontentloaded')
      await tray.waitForFunction(
        ({ theme, firstHelpLabel }) =>
          document.documentElement.dataset.theme === theme &&
          document.querySelector('.tray-flyout-help .tray-item-label')?.textContent?.trim() ===
            firstHelpLabel,
        { theme, firstHelpLabel: catalogValue(lang, TRAY_HELP_KEYS[0]) }
      )

      const moreExpected = expectedHelpTokens(MORE_HELP_KEYS, [5, 7, 8]).map((key) =>
        key === 'sep' ? 'sep' : catalogValue(lang, key)
      )
      const more = await page.evaluate(async () => {
        const wrapper = document.querySelector('.topbar-menu-wrapper')
        const moreButton = wrapper?.querySelector('button[aria-haspopup="menu"]')
        if (!wrapper || !moreButton) return { error: 'no More menu trigger' }
        moreButton.click()
        await new Promise((resolve) => setTimeout(resolve, 120))
        const menu = wrapper.querySelector('.topbar-dropdown-menu')
        const helpButton = menu?.querySelector(':scope > button[aria-haspopup="menu"]')
        if (!menu || !helpButton) return { error: 'More menu did not open' }
        const menuHeightBefore = menu.getBoundingClientRect().height
        helpButton.click()
        await new Promise((resolve) => setTimeout(resolve, 200))
        const help = document.querySelector('.topbar-help-flyout')
        if (!help || help.parentElement !== document.body) {
          return { error: 'Help flyout did not open portaled to document.body' }
        }
        const tokens = [...help.children]
          .map((child) =>
            child.classList.contains('topbar-menu-divider')
              ? 'sep'
              : (child.querySelector('span')?.textContent ?? '').trim()
          )
          .filter(Boolean)
        const rows = [...help.querySelectorAll('.topbar-menu-item')]
        const menuRect = menu.getBoundingClientRect()
        const flyoutRect = help.getBoundingClientRect()
        const problems = []
        if (Math.abs(menuRect.height - menuHeightBefore) > 1) {
          problems.push('opening Help changed the More menu height')
        }
        if (help.scrollWidth > help.clientWidth + 1) problems.push('flyout scroll overflow')
        if (menu.scrollWidth > menu.clientWidth + 1) problems.push('menu scroll overflow')
        if (menuRect.left < -0.5 || menuRect.right > window.innerWidth + 0.5) {
          problems.push('menu outside viewport')
        }
        if (
          flyoutRect.left < -0.5 ||
          flyoutRect.right > window.innerWidth + 0.5 ||
          flyoutRect.top < -0.5 ||
          flyoutRect.bottom > window.innerHeight + 0.5
        ) {
          problems.push(
            `flyout outside viewport (${Math.round(flyoutRect.left)},${Math.round(flyoutRect.top)}-${Math.round(flyoutRect.right)},${Math.round(flyoutRect.bottom)} of ${window.innerWidth}x${window.innerHeight})`
          )
        }
        const overlapsMore =
          flyoutRect.left < menuRect.right - 1 && flyoutRect.right > menuRect.left + 1
        if (overlapsMore) problems.push('flyout overlaps the More menu')
        const gap =
          flyoutRect.right <= menuRect.left
            ? menuRect.left - flyoutRect.right
            : flyoutRect.left - menuRect.right
        if (gap < 2 || gap > 16) problems.push(`flyout gap to More menu is ${Math.round(gap)}px`)
        for (const row of rows) {
          const label = row.querySelector('span')
          if (!label || label.scrollWidth > label.clientWidth + 1) {
            problems.push(`${label?.textContent ?? 'row'}: label clipped`)
          }
          if (row.scrollWidth > row.clientWidth + 1) problems.push('row clipped')
          if (
            label &&
            label.getBoundingClientRect().right > row.getBoundingClientRect().right + 0.5
          ) {
            problems.push(`${label.textContent}: label outside row`)
          }
          if (row.getBoundingClientRect().right > flyoutRect.right + 0.5) {
            problems.push(`${label?.textContent ?? 'row'}: row outside flyout`)
          }
          if (row.getBoundingClientRect().bottom > window.innerHeight + 0.5) {
            problems.push(`${label?.textContent ?? 'row'}: row below viewport`)
          }
        }
        const root = document.documentElement
        const probe = document.createElement('div')
        probe.style.backgroundColor = 'var(--bg-1)'
        document.body.appendChild(probe)
        const themedSurface = getComputedStyle(probe).backgroundColor
        probe.remove()
        const topLevelFirst = menu
          .querySelector(':scope > button.topbar-menu-item')
          ?.textContent?.trim()
        return {
          theme: root.dataset.theme,
          helpBackground: getComputedStyle(help).backgroundColor,
          menuBackground: getComputedStyle(menu).backgroundColor,
          themedSurface,
          tokens,
          problems,
          topLevelFirst,
          menuWidth: Math.round(menuRect.width),
          flyoutWidth: Math.round(flyoutRect.width),
          gap: Math.round(gap)
        }
      })
      assert.ok(!more.error, `More Help ${combo}: ${more.error}`)
      assert.deepEqual(more.tokens, moreExpected, `More Help order or labels differ for ${combo}`)
      assert.equal(more.theme, theme, `More Help ${combo} reports theme ${more.theme}`)
      assert.equal(
        more.helpBackground,
        more.menuBackground,
        `More Help ${combo} does not share the More menu surface`
      )
      assert.equal(
        more.helpBackground,
        more.themedSurface,
        `More Help ${combo} does not use the active --bg-1 surface`
      )
      moreSurfaces.add(more.helpBackground)
      assert.equal(
        more.topLevelFirst,
        catalogValue(lang, 'topBar.moreMenu.donate'),
        `More menu must start with Donate for ${combo}`
      )
      assert.deepEqual(more.problems, [], `More Help clips or overflows for ${combo}`)

      const trayExpected = expectedHelpTokens(TRAY_HELP_KEYS, [5, 8, 9]).map((key) =>
        key === 'sep' ? 'sep' : catalogValue(lang, key)
      )
      const trayHelp = await tray.evaluate(async () => {
        const card = document.querySelector('.tray-flyout-help')
        const trigger = document.querySelector('[data-flyout-trigger="help"]')
        if (!card || !trigger) return { error: 'no tray Help flyout' }
        trigger.click()
        await new Promise((resolve) => setTimeout(resolve, 250))
        const group = card.querySelector('.tray-group')
        const tokens = [...group.children]
          .map((child) =>
            child.classList.contains('tray-sub-sep')
              ? 'sep'
              : (child.querySelector('.tray-item-label')?.textContent ?? '').trim()
          )
          .filter(Boolean)
        const rows = [...card.querySelectorAll('.tray-sub-item')]
        const cardRect = card.getBoundingClientRect()
        const slotRect = document.querySelector('.tray-flyout-slot')?.getBoundingClientRect()
        const stage = document.querySelector('.tray-stage')
        const mainCard = document.querySelector('.tray-stage > .tray-card:not(.tray-flyout)')
        const problems = []
        if (!card.classList.contains('is-open')) problems.push('Help flyout did not open')
        if (card.scrollWidth > card.clientWidth + 1) problems.push('card scroll overflow')
        if (stage && stage.scrollWidth > stage.clientWidth + 1)
          problems.push('stage overflows window')
        if (slotRect && cardRect.width > slotRect.width + 1) {
          problems.push(
            `card wider than slot (${Math.round(cardRect.width)}>${Math.round(slotRect.width)})`
          )
        }
        if (mainCard) {
          const mainRect = mainCard.getBoundingClientRect()
          const gap =
            stage?.dataset.flyoutSide === 'right'
              ? cardRect.left - mainRect.right
              : mainRect.left - cardRect.right
          if (gap < -0.5 || gap > 12)
            problems.push(`flyout gap to main card is ${Math.round(gap)}px`)
        }
        for (const row of rows) {
          const label = row.querySelector('.tray-item-label')
          if (!label || label.scrollWidth > label.clientWidth + 1) {
            problems.push(`${label?.textContent ?? 'row'}: label clipped`)
          }
          if (row.scrollWidth > row.clientWidth + 1) {
            problems.push(`${label?.textContent ?? 'row'}: row clipped`)
          }
          if (
            label &&
            label.getBoundingClientRect().right > row.getBoundingClientRect().right + 0.5
          ) {
            problems.push(`${label.textContent}: label outside row`)
          }
          if (row.getBoundingClientRect().right > cardRect.right + 0.5) {
            problems.push(`${label?.textContent ?? 'row'}: row outside card`)
          }
        }
        const root = document.documentElement
        const probe = document.createElement('div')
        probe.style.backgroundColor = 'var(--tray-bg)'
        document.body.appendChild(probe)
        const themedSurface = getComputedStyle(probe).backgroundColor
        probe.remove()
        return {
          theme: root.dataset.theme,
          cardBackground: getComputedStyle(card).backgroundColor,
          mainCardBackground: mainCard ? getComputedStyle(mainCard).backgroundColor : null,
          themedSurface,
          tokens,
          problems,
          cardWidth: Math.round(cardRect.width),
          slotWidth: Math.round(slotRect?.width ?? 0)
        }
      })
      assert.ok(!trayHelp.error, `Tray Help ${combo}: ${trayHelp.error}`)
      assert.deepEqual(
        trayHelp.tokens,
        trayExpected,
        `Tray Help order or labels differ for ${combo}`
      )
      assert.equal(trayHelp.theme, theme, `Tray Help ${combo} reports theme ${trayHelp.theme}`)
      assert.equal(
        trayHelp.cardBackground,
        trayHelp.themedSurface,
        `Tray Help ${combo} does not use the active --tray-bg surface`
      )
      assert.equal(
        trayHelp.cardBackground,
        trayHelp.mainCardBackground,
        `Tray Help ${combo} does not share the main tray card surface`
      )
      traySurfaces.add(trayHelp.cardBackground)
      assert.deepEqual(trayHelp.problems, [], `Tray Help clips or overflows for ${combo}`)
      console.log(
        `[e2e] Help menus ${combo}: tray card ${trayHelp.cardWidth}px / slot ${trayHelp.slotWidth}px, More ${more.menuWidth}px`
      )
    }
    assert.equal(
      moreSurfaces.size,
      HELP_THEMES.length,
      `More Help ${lang} did not change surface across themes`
    )
    assert.equal(
      traySurfaces.size,
      HELP_THEMES.length,
      `Tray Help ${lang} did not change surface across themes`
    )
  }

  settings = { ...settings, language: 'en', theme: originalTheme }
  await page.evaluate((next) => window.api.saveSettings(next), settings)
}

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

    // Accent intensity: clicking the track jumps straight to that value, the
    // swatches follow live, and the chosen swatch carries a centered check.
    await page.locator('.settings-nav-btn').nth(1).click()
    const intensitySlider = page.locator('#settings-accent-intensity')
    await intensitySlider.waitFor({ state: 'visible' })
    const intensityBox = await intensitySlider.boundingBox()
    assert.ok(intensityBox && intensityBox.width > 50, 'intensity slider should have a track')
    const swatchBefore = await page.evaluate(
      () =>
        getComputedStyle(document.querySelector('.tint-option.is-active .tint-swatch'))
          .backgroundColor
    )
    await page.mouse.click(
      intensityBox.x + intensityBox.width * 0.25,
      intensityBox.y + intensityBox.height / 2
    )
    await page.waitForTimeout(100)
    const jumpedIntensity = Number(await intensitySlider.inputValue())
    assert.ok(
      jumpedIntensity >= 15 && jumpedIntensity <= 35,
      `clicking the intensity track should jump to ~25, got ${jumpedIntensity}`
    )
    const swatchAfter = await page.evaluate(
      () =>
        getComputedStyle(document.querySelector('.tint-option.is-active .tint-swatch'))
          .backgroundColor
    )
    assert.notEqual(swatchAfter, swatchBefore, 'accent swatches should follow the live intensity')
    const checkCenter = await page.evaluate(() => {
      const check = document.querySelector('.tint-option.is-active .tint-check')
      const swatch = document.querySelector('.tint-option.is-active .tint-swatch')
      if (!check || !swatch) return null
      const a = check.getBoundingClientRect()
      const b = swatch.getBoundingClientRect()
      return Math.max(
        Math.abs(a.x + a.width / 2 - (b.x + b.width / 2)),
        Math.abs(a.y + a.height / 2 - (b.y + b.height / 2))
      )
    })
    assert.ok(
      checkCenter !== null && checkCenter <= 1.5,
      'the selected accent swatch should show a centered check'
    )
    await page.mouse.click(
      intensityBox.x + intensityBox.width - 2,
      intensityBox.y + intensityBox.height / 2
    )
    await page.waitForTimeout(150)
    assert.equal(await intensitySlider.inputValue(), '100', 'clicking the right edge restores 100')

    // Dragging must keep the panel backdrop hidden past the idle window until
    // the pointer is released, so the live preview is not interrupted mid-drag.
    await page.mouse.move(
      intensityBox.x + intensityBox.width * 0.3,
      intensityBox.y + intensityBox.height / 2
    )
    await page.mouse.down()
    await page.mouse.move(
      intensityBox.x + intensityBox.width * 0.65,
      intensityBox.y + intensityBox.height / 2,
      { steps: 5 }
    )
    await page.waitForTimeout(1500)
    assert.equal(
      await page.evaluate(() =>
        document.querySelector('.panel-overlay')?.classList.contains('is-peeking')
      ),
      true,
      'the backdrop stays hidden while the slider is held past the idle timeout'
    )
    await page.mouse.up()
    await page.waitForTimeout(220)
    assert.equal(
      await page.evaluate(() =>
        document.querySelector('.panel-overlay')?.classList.contains('is-peeking')
      ),
      false,
      'releasing the slider restores the backdrop'
    )
    await page.mouse.click(
      intensityBox.x + intensityBox.width - 2,
      intensityBox.y + intensityBox.height / 2
    )
    await page.waitForTimeout(150)
    assert.equal(await intensitySlider.inputValue(), '100', 'restoring the slider returns to 100')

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
      await page.locator('[role="tab"][aria-selected="true"]').focus()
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

    await checkHelpMenus(app, page)

    console.log(
      'E2E PASS: launch, seeding, Settings focus trap/restore, context menu keyboard, tabs, feed/folder deletion, OPML import, backup restore, Help menus across six languages and three themes'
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
