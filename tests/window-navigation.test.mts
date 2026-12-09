import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from 'node:test'
import { isAppNavigation } from '../src/main/window-navigation.ts'

const DEV_URL = 'http://localhost:5173/'
const FILE_URL = pathToFileURL(path.join('C:', 'app', 'out', 'renderer', 'index.html')).href

test('allows navigation inside the dev server origin', () => {
  assert.equal(isAppNavigation('http://localhost:5173/index.html', DEV_URL), true)
  assert.equal(isAppNavigation('http://localhost:5173/#/settings', DEV_URL), true)
})

test('rejects another origin in development', () => {
  assert.equal(isAppNavigation('https://evil.example/', DEV_URL), false)
  assert.equal(isAppNavigation('http://localhost:5174/', DEV_URL), false)
})

test('rejects non-http schemes even when they look local', () => {
  assert.equal(isAppNavigation('javascript:alert(1)', DEV_URL), false)
  assert.equal(isAppNavigation('file:///C:/app/out/renderer/index.html', DEV_URL), false)
})

test('allows files inside the packaged renderer folder', () => {
  const sibling = pathToFileURL(
    path.join('C:', 'app', 'out', 'renderer', 'assets', 'index.js')
  ).href
  assert.equal(isAppNavigation(FILE_URL, FILE_URL), true)
  assert.equal(isAppNavigation(sibling, FILE_URL), true)
})

test('rejects files outside the packaged renderer folder', () => {
  const outside = pathToFileURL(path.join('C:', 'app', 'out', 'main', 'index.js')).href
  assert.equal(isAppNavigation(outside, FILE_URL), false)
  assert.equal(isAppNavigation('https://evil.example/', FILE_URL), false)
})

test('rejects malformed URLs', () => {
  assert.equal(isAppNavigation('not a url', DEV_URL), false)
  assert.equal(isAppNavigation('http://localhost:5173/', 'not a url'), false)
})
