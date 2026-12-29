import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findBrowserWindowOptions } from '../scripts/lib/browser-window-scan.mjs'

test('browser window scan reads nested option literals, strings and comments', () => {
  const source = `
    const win = new BrowserWindow({
      width: 800,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true },
      title: 'closing }) brace in a string',
      // comment with new BrowserWindow({ fake: true })
      webSecurity: true
    })
    const tray = new BrowserWindow({ webPreferences: { contextIsolation: true } })
  `
  const options = findBrowserWindowOptions(source) as string[]
  assert.equal(options.length, 2)
  assert.match(options[0], /sandbox: true/)
  assert.match(options[0], /webSecurity: true/)
  assert.match(options[1], /contextIsolation: true/)
})

test('browser window scan ignores a commented call and accepts property access', () => {
  const options = findBrowserWindowOptions(`
    // new BrowserWindow({ width: 1 })
    const x = new electron.BrowserWindow({ width: 300 })
    const y = BrowserWindow({ width: 400 })
  `) as string[]
  assert.equal(options.length, 1)
  assert.match(options[0], /width: 300/)
})
