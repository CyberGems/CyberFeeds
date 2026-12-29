import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { TINTS } from '../src/shared/tints.ts'

const BOOT_PATH = new URL('../src/renderer/theme-boot.js', import.meta.url)
const boot = fs.readFileSync(BOOT_PATH, 'utf8')

test('theme-boot tint table matches TINTS for dark and light faces', () => {
  for (const tint of TINTS) {
    const pattern = new RegExp(
      `${tint.id}:\\s*\\{\\s*dark:\\s*'(#[0-9a-fA-F]{6})',\\s*light:\\s*'(#[0-9a-fA-F]{6})'`
    )
    const match = pattern.exec(boot)
    assert.ok(match, `theme-boot.js has no entry for ${tint.id}`)
    assert.equal(match[1].toLowerCase(), tint.dark.toLowerCase(), `${tint.id} dark`)
    assert.equal(match[2].toLowerCase(), tint.light.toLowerCase(), `${tint.id} light`)
  }
})

test('theme-boot covers every theme face background', () => {
  const themes = JSON.parse(
    fs.readFileSync(new URL('../src/shared/themes.json', import.meta.url), 'utf8')
  ).themes as string[]
  for (const theme of themes) {
    assert.match(boot, new RegExp(`\\b${theme}:\\s*'#[0-9a-fA-F]{6}'`), `missing ${theme} bg`)
  }
})
