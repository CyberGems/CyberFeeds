import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import { TINTS, tintVars } from '../src/shared/tints.ts'

const BOOT_PATH = new URL('../src/renderer/theme-boot.js', import.meta.url)
const boot = fs.readFileSync(BOOT_PATH, 'utf8')

function runBoot(storage: Record<string, string>): {
  accent: string | undefined
  theme: string | undefined
} {
  const properties = new Map<string, string>()
  const attributes: Record<string, string> = {}
  const document = {
    documentElement: {
      style: {
        setProperty: (name: string, value: string) => properties.set(name, value)
      },
      setAttribute: (name: string, value: string) => {
        attributes[name] = value
      }
    }
  }
  const localStorage = { getItem: (key: string) => storage[key] ?? null }
  vm.runInNewContext(boot, { document, localStorage })
  return { accent: properties.get('--accent'), theme: attributes['data-theme'] }
}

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

test('theme-boot paints the stored tint at the live intensity before first paint', () => {
  for (const theme of ['dark', 'grayscale', 'light'] as const) {
    for (const tint of TINTS) {
      for (const intensity of [0, 50, 100]) {
        const result = runBoot({
          'cyberfeeds-theme': theme,
          'cyberfeeds-tint': tint.id,
          'cyberfeeds-intensity': String(intensity)
        })
        assert.equal(result.theme, theme)
        assert.equal(
          result.accent,
          tintVars(tint.id, theme, intensity).accent,
          `${theme}/${tint.id}/${intensity} boot accent must match the rendered accent`
        )
      }
    }
  }

  const fallback = runBoot({})
  assert.equal(fallback.theme, 'dark')
  assert.equal(fallback.accent, tintVars('cyan', 'dark', 100).accent)
  assert.equal(
    runBoot({ 'cyberfeeds-intensity': 'nope' }).accent,
    tintVars('cyan', 'dark', 100).accent
  )
  assert.equal(
    runBoot({ 'cyberfeeds-theme': 'light', 'cyberfeeds-intensity': '62' }).accent,
    tintVars('cyan', 'light', 60).accent
  )
})
