// End-to-end smoke over the real Electron app with Playwright.
//
// Launches the app with an isolated profile, skips onboarding, opens Settings
// and verifies the dialog focus behavior (trap while open, restore on close)
// with real browser event handling instead of the test harness.
//
// Requires a build: npm run build && npm run e2e
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { _electron as electron } from '@playwright/test'

const repo = path.resolve(import.meta.dirname, '..')
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberfeeds-e2e-'))
const env = { ...process.env, CYBERFEEDS_USER_DATA_DIR: dataDir }
delete env.ELECTRON_RUN_AS_NODE

const app = await electron.launch({ args: [repo], env })
try {
  // firstWindow() can be the hidden tray window: pick the main renderer.
  let page = null
  for (let attempt = 0; attempt < 100 && !page; attempt++) {
    for (const candidate of app.windows()) {
      const url = candidate.url()
      if (url.endsWith('/index.html') && !url.includes('/tray') && !url.includes('/notifier')) {
        await candidate.waitForLoadState('domcontentloaded')
        page = candidate
        break
      }
    }
    if (!page) await new Promise((resolve) => setTimeout(resolve, 100))
  }
  assert.ok(page, 'main window should open')

  // A fresh profile starts with the onboarding wizard.
  await page.locator('.onboarding-overlay').waitFor({ state: 'visible' })
  await page.locator('.onboarding-skip').click()
  await page.locator('.onboarding-overlay').waitFor({ state: 'hidden' })

  // Focus a real control so the restore can be observed later. Not an input:
  // the app deliberately ignores shortcuts typed into editable fields.
  const opener = page.locator('button.btn.btn-ghost.btn-icon.no-drag').first()
  await opener.focus()

  await page.keyboard.press('Control+,')
  const panel = page.locator('.settings-panel')
  await panel.waitFor({ state: 'visible' })
  assert.equal(await panel.getAttribute('role'), 'dialog')
  assert.equal(await panel.getAttribute('aria-modal'), 'true')

  const focusInside = () =>
    page.evaluate(() => {
      const panel = document.querySelector('.settings-panel')
      return Boolean(panel && document.activeElement && panel.contains(document.activeElement))
    })

  assert.equal(await focusInside(), true, 'opening should move focus into the panel')
  for (let i = 0; i < 8; i++) await page.keyboard.press('Tab')
  assert.equal(await focusInside(), true, 'Tab should stay inside the panel')

  // Closing hands focus back to the element that had it before.
  const openerHandle = await opener.elementHandle()
  await page.locator('.settings-nav-close').click()
  await panel.waitFor({ state: 'hidden' })
  const restored = await page.evaluate((el) => document.activeElement === el, openerHandle)
  assert.equal(restored, true, 'closing should restore focus to the opener')

  console.log('E2E PASS: launch, onboarding, Settings focus trap and focus restore')
} finally {
  await app.close()
  fs.rmSync(dataDir, { recursive: true, force: true })
}
