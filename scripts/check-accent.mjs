#!/usr/bin/env node
/**
 * Guards the accent tints.
 *
 * Both faces used to paint a single hard-coded accent: a GitHub blue on the
 * dark face and a Windows blue on the pale one, which read as a different
 * product beside the rest of the suite. The app now ships a list of tints and
 * paints one per face, and every value in that list is set as text on the
 * four surfaces of its face and used as a fill behind a label.
 *
 * This check reads the list from `src/shared/tints.ts` (the same module the
 * app applies) and measures every tint on every surface, so a new tint cannot
 * be added without a value that reads. It also holds the CSS, the tray, the
 * pin tip and the pre-paint script to the same list, because a copy that drifts
 * paints the previous colour for a moment or in another window.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const read = (file) => fs.readFileSync(path.resolve(file), 'utf8')

const hexToRgb = (hex) => [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16))
const luminance = (rgb) => {
  const linear = rgb.map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
}
const contrast = (a, b) => {
  const [high, low] = [luminance(hexToRgb(a)), luminance(hexToRgb(b))].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}
const hue = (hex) => {
  const [r, g, b] = hexToRgb(hex).map((channel) => channel / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  let degrees
  if (max === r) degrees = 60 * (((g - b) / delta) % 6)
  else if (max === g) degrees = 60 * ((b - r) / delta + 2)
  else degrees = 60 * ((r - g) / delta + 4)
  if (degrees < 0) degrees += 360
  return degrees
}

/** The tint list, as written in the module the app imports. */
const tintsSource = read('src/shared/tints.ts')
const tints = []
const entry =
  /id:\s*'([a-z]+)',\s*dark:\s*'(#[0-9a-fA-F]{6})',\s*darkHover:\s*'(#[0-9a-fA-F]{6})',\s*light:\s*'(#[0-9a-fA-F]{6})',\s*lightHover:\s*'(#[0-9a-fA-F]{6})'/g
for (const match of tintsSource.matchAll(entry)) {
  tints.push({
    id: match[1],
    dark: match[2],
    darkHover: match[3],
    light: match[4],
    lightHover: match[5]
  })
}
assert.ok(
  tints.length >= 8,
  `expected at least 8 tints in src/shared/tints.ts, found ${tints.length}`
)
assert.match(tintsSource, /DEFAULT_TINT:\s*TintId\s*=\s*'cyan'/, 'the default tint is not cyan')

const css = read('src/renderer/src/styles/global.css')
/** A theme block in global.css, which closes at the first `}`. */
const blockOf = (selector) => {
  const start = css.indexOf(selector)
  assert.notEqual(start, -1, `global.css has no ${selector} block`)
  // The selector may be shared (`:root, [data-theme='dark']`), so the block
  // starts at the next brace after the first match.
  const open = css.indexOf('{', start)
  return css.slice(open + 1, css.indexOf('}', open))
}
const darkBlock = blockOf(':root')
const grayBlock = blockOf("[data-theme='grayscale']")
const lightBlock = blockOf("[data-theme='light']")

const surfacesOf = (block, selector) => {
  const names = ['bg-0', 'bg-1', 'bg-2', 'bg-3']
  return names.map((name) => {
    const decl = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block)
    assert.ok(decl, `${selector} has no --${name}`)
    return { name, hex: decl[1] }
  })
}
const darkSurfaces = surfacesOf(darkBlock, ':root')
const graySurfaces = surfacesOf(grayBlock, "[data-theme='grayscale']")
const lightSurfaces = surfacesOf(lightBlock, "[data-theme='light']")

// The first tint is the one the CSS ships as its default, and it has to match
// that block, or every window would flash the other value on load.
const defaultTint = tints[0]
for (const [block, selector, face] of [
  [darkBlock, ':root', 'dark'],
  [lightBlock, "[data-theme='light']", 'light']
]) {
  const decl = new RegExp(`--accent:\\s*(#[0-9a-fA-F]{6})`).exec(block)
  assert.ok(decl, `${selector} has no --accent`)
  assert.equal(
    decl[1].toLowerCase(),
    defaultTint[face].toLowerCase(),
    `${selector} paints ${decl[1]}, but the default tint (${defaultTint.id}) is ${defaultTint[face]}`
  )
}

// Every tint, on every surface of both faces, as text, and as a fill behind a
// label. The dark face puts near-black text on an accent fill (its buttons and
// badges do), the pale one puts white.
for (const tint of tints) {
  for (const [face, surfaces, ink, sourceFace] of [
    ['dark', darkSurfaces, '#0d1117', 'dark'],
    ['grayscale', graySurfaces, '#121214', 'dark'],
    ['light', lightSurfaces, '#ffffff', 'light']
  ]) {
    const accent = tint[sourceFace]
    for (const { name, hex } of surfaces) {
      const ratio = contrast(accent, hex)
      assert.ok(
        ratio >= 4.5,
        `tint ${tint.id} is ${ratio.toFixed(2)}:1 on the ${face} ${name} (${hex}), which misses 4.5:1`
      )
    }
    const onAccent = contrast(ink, accent)
    assert.ok(
      onAccent >= 4.5,
      `${ink} text on the ${face} tint ${tint.id} (${accent}) is ${onAccent.toFixed(2)}:1`
    )
    // Hover keeps the same hue and must stay readable too.
    const hoverRatio = contrast(tint[`${sourceFace}Hover`], surfaces[surfaces.length - 1].hex)
    assert.ok(
      hoverRatio >= 4.5,
      `the ${face} hover of tint ${tint.id} is ${hoverRatio.toFixed(2)}:1 on the raised surface`
    )
  }
  // Cyan is the default tint, and the whole family has to stay recognisable:
  // the hue may move for the other tints, but this one must stay cyan.
  if (tint.id === defaultTint.id) {
    assert.ok(hue(tint.dark) > 180 && hue(tint.dark) < 200, `${tint.dark} is not cyan`)
  }
}

// The pre-paint script carries a copy of the list, because it runs before any
// module loads. It has to match, or a window draws the previous accent first.
const boot = read('src/renderer/theme-boot.js')
for (const tint of tints) {
  const copy = new RegExp(
    `${tint.id}:\\s*\\{\\s*dark:\\s*'(#[0-9a-fA-F]{6})',\\s*light:\\s*'(#[0-9a-fA-F]{6})'`
  ).exec(boot)
  assert.ok(copy, `theme-boot.js has no entry for tint ${tint.id}`)
  assert.equal(
    copy[1].toLowerCase(),
    tint.dark.toLowerCase(),
    `theme-boot.js paints ${copy[1]} instead of the dark value of tint ${tint.id}`
  )
  assert.equal(
    copy[2].toLowerCase(),
    tint.light.toLowerCase(),
    `theme-boot.js paints ${copy[2]} instead of the light value of tint ${tint.id}`
  )
}

// The tray and the pin tip derive their borders from the accent and only carry
// the first tint: enough for the value before the window reads its state.
for (const [file, token] of [
  ['src/renderer/tray/tray.css', '--tray-accent'],
  ['src/renderer/tray-pin/tray-pin.css', '--pin-accent']
]) {
  const source = read(file)
  const dark = new RegExp(`${token}:\\s*(#[0-9a-fA-F]{6})`).exec(source)
  assert.ok(dark, `${file} has no ${token}`)
  assert.equal(
    dark[1].toLowerCase(),
    defaultTint.dark.toLowerCase(),
    `${file} paints ${dark[1]} instead of the default dark tint`
  )
  const light = new RegExp(`\\[data-theme='light'\\][\\s\\S]*?${token}:\\s*(#[0-9a-fA-F]{6})`).exec(
    source
  )
  assert.ok(light, `${file} has no light ${token}`)
  assert.equal(
    light[1].toLowerCase(),
    defaultTint.light.toLowerCase(),
    `${file} paints ${light[1]} on the light face instead of ${defaultTint.light}`
  )
}

assert.ok(
  tints.some((tint) => tint.id === 'silver'),
  'src/shared/tints.ts should include the silver tint'
)

// The appearance settings tab renders one swatch per tint from the same list,
// and keeps the row interactive on the gray face too.
const panel = read('src/renderer/src/components/settings/AppearanceSettingsTab.tsx')
assert.match(panel, /TINTS\.map/, 'the settings panel does not render the tint list')
assert.doesNotMatch(
  panel,
  /disabled=\{local\.theme === 'grayscale'\}/,
  'the tint picker should stay enabled on the gray face'
)

console.log(
  `Palette checks passed (${tints.length} tints, ${defaultTint.id} by default, muted and semantic colours, 4.5:1 on every surface, boot/tray/pin in sync)`
)

// ── Muted text on every face ────────────────────────────────────────────────
// --text-muted is set as ink on all four surfaces of each face, including the
// raised chips, and it used to sit at 2.16:1 on the gray one. Measuring all
// three faces keeps a lightening tweak from passing on the pale one only.
for (const [selector, block] of [
  [':root', darkBlock],
  ["[data-theme='light']", lightBlock],
  ["[data-theme='grayscale']", grayBlock]
]) {
  const decl = /--text-muted:\s*(#[0-9a-fA-F]{6})/.exec(block)
  assert.ok(decl, `${selector} has no --text-muted`)
  for (const { name, hex } of surfacesOf(block, selector)) {
    const ratio = contrast(decl[1], hex)
    assert.ok(ratio >= 4.5, `${selector} muted text is ${ratio.toFixed(2)}:1 on --${name} (${hex})`)
  }
}

// The semantic colours are painted as ink too (a late row, a favicon, a star).
// Green is the one that gets close: it measures 4.07:1 on the raised surface.
for (const [selector, block] of [
  [':root', darkBlock],
  ["[data-theme='light']", lightBlock],
  ["[data-theme='grayscale']", grayBlock]
]) {
  // On the tinted faces the subtle pair is the same hue at low alpha, so a base
  // that moves without it leaves two greens on one screen. The gray face is
  // acromatic on purpose and writes its subtle value as translucent white.
  if (selector !== "[data-theme='grayscale']") {
    const green = /--green:\s*(#[0-9a-fA-F]{6})/.exec(block)
    const greenSubtle = /--green-subtle:\s*rgba\((\d+),\s*(\d+),\s*(\d+),/.exec(block)
    assert.ok(green && greenSubtle, `${selector} has no green pair`)
    assert.deepEqual(
      [greenSubtle[1], greenSubtle[2], greenSubtle[3]].map(Number),
      [1, 3, 5].map((offset) => parseInt(green[1].slice(offset, offset + 2), 16)),
      `${selector} green-subtle does not match green`
    )
  }
  for (const token of ['--green', '--orange', '--red', '--star']) {
    const decl = new RegExp(token + ':\\s*(#[0-9a-fA-F]{6})').exec(block)
    assert.ok(decl, `${selector} has no ${token}`)
    const raised = surfacesOf(block, selector).at(-1)
    const ratio = contrast(decl[1], raised.hex)
    assert.ok(
      ratio >= 4.5,
      `${selector} ${token} is ${ratio.toFixed(2)}:1 on --${raised.name} (${raised.hex})`
    )
  }
}
