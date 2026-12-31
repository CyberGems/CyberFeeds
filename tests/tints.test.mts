// Runs on Node 22.18 or newer: the test imports the TypeScript module directly
// and relies on Node's built-in type stripping (declared in package.json engines).
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import {
  COLOR_INTENSITY_STEP,
  DEFAULT_COLOR_INTENSITY,
  DEFAULT_TINT,
  MIN_COLOR_INTENSITY_MULTIPLIER,
  TINTS,
  applyTintVars,
  normalizeColorIntensity,
  normalizeTintId,
  tintSwatchColor,
  tintVars,
  type TintTarget
} from '../src/shared/tints.ts'

test('the default tint is cyan first, includes silver, and has a value per face', () => {
  assert.equal(DEFAULT_TINT, 'cyan')
  assert.equal(TINTS[0].id, 'cyan')
  assert.ok(TINTS.some((tint) => tint.id === 'silver'))
  for (const tint of TINTS) {
    assert.match(tint.dark, /^#[0-9a-f]{6}$/)
    assert.match(tint.light, /^#[0-9a-f]{6}$/)
    assert.notEqual(tint.dark, tint.light, `${tint.id} paints the same value on both faces`)
  }
})

test('an unknown or missing tint falls back to the default', () => {
  for (const value of [undefined, null, '', 'magenta', 7, {}]) {
    assert.equal(normalizeTintId(value), DEFAULT_TINT)
  }
  assert.equal(normalizeTintId('pink'), 'pink')
  assert.equal(normalizeTintId('silver'), 'silver')
  // Ids that left the set resolve to their successor instead of the default.
  assert.equal(normalizeTintId('orange'), 'amber')
  assert.equal(normalizeTintId('mint'), 'green')
})

test('every pair of tints is visibly apart on both faces', () => {
  // Two swatches that differ only in name are a trap: the colour is the whole
  // control. The floor is the one SUITE-TINTS.md sets (CIE Lab distance 20).
  const lab = (hex: string): number[] => {
    const [r, g, b] = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16))
      .map((c): number => {
        const s = c / 255
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      })
    const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
    const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
    return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
  }
  const deltaE = (a: string, b: string): number => {
    const [l1, a1, b1] = lab(a)
    const [l2, a2, b2] = lab(b)
    return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
  }
  for (let i = 0; i < TINTS.length; i += 1) {
    for (let j = i + 1; j < TINTS.length; j += 1) {
      // Cyan and silver are frozen by the suite rule, and their pale values
      // converge; that pair is the documented exception.
      if ([TINTS[i].id, TINTS[j].id].sort().join('/') === 'cyan/silver') continue
      for (const face of ['dark', 'light'] as const) {
        const distance = deltaE(TINTS[i][face], TINTS[j][face])
        assert.ok(
          distance >= 20,
          `${TINTS[i].id}/${TINTS[j].id} on ${face} are only ${distance.toFixed(1)} apart`
        )
      }
    }
  }
})

test('the dark face takes the dark value and the pale face the light one', () => {
  const dark = tintVars('pink', 'dark')
  const light = tintVars('pink', 'light')
  assert.ok(dark && light)
  assert.equal(dark.accent, '#ef8fc7')
  assert.equal(light.accent, '#7e2559')
  assert.equal(dark.accentRgb, '239, 143, 199')
  assert.match(dark.accentSubtle, /^rgba\(239, 143, 199, /)
})

test('the gray face preserves the selected tint and supports silver', () => {
  const pink = tintVars('pink', 'grayscale')
  assert.equal(pink.accent, '#ef8fc7')
  assert.equal(pink.accentRgb, '239, 143, 199')
  const silver = tintVars('silver', 'grayscale')
  assert.equal(silver.accent, '#d4d4d8')
  const lightSilver = tintVars('silver', 'light')
  assert.equal(lightSilver.accent, '#4b5563')
})

test('applying a tint writes the family the window asked for', () => {
  const written = new Map()
  const target: TintTarget = {
    style: {
      setProperty: (name, value) => written.set(name, value),
      removeProperty: (name) => written.delete(name)
    }
  }
  applyTintVars(target, 'green', 'dark', 'tray')
  assert.equal(written.get('--tray-accent'), '#a8ff3e')
  assert.equal(written.get('--tray-accent-hover'), '#b8ff61')
  assert.ok(!written.has('--accent'))
})

test('switching to the gray face preserves the selected tint and allows silver', () => {
  const written = new Map()
  const target: TintTarget = {
    style: {
      setProperty: (name, value) => written.set(name, value),
      removeProperty: (name) => written.delete(name)
    }
  }
  applyTintVars(target, 'pink', 'dark', '')
  assert.equal(written.get('--accent'), '#ef8fc7')
  applyTintVars(target, 'pink', 'grayscale', '')
  assert.equal(written.get('--accent'), '#ef8fc7')
  applyTintVars(target, 'silver', 'grayscale', '')
  assert.equal(written.get('--accent'), '#d4d4d8')
})

const FACES = ['dark', 'grayscale', 'light'] as const
const SURFACES: Record<(typeof FACES)[number], string[]> = {
  dark: ['#0d1117', '#161b22', '#21262d', '#30363d'],
  grayscale: ['#121214', '#18181b', '#27272a', '#3f3f46'],
  light: ['#dfe2ea', '#eceff6', '#d6dae5', '#cad0de']
}
const INK: Record<(typeof FACES)[number], string> = {
  dark: '#0d1117',
  grayscale: '#121214',
  light: '#ffffff'
}

const hexToRgb = (hex: string): number[] =>
  [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16))

const luminance = (hex: string): number => {
  const linear = hexToRgb(hex).map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
}

const contrast = (a: string, b: string): number => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}

const hslSaturation = (hex: string): number => {
  const [r, g, b] = hexToRgb(hex).map((channel) => channel / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return 0
  const delta = max - min
  return (l > 0.5 ? delta / (2 - max - min) : delta / (max + min)) * 100
}

const readSource = (rel: string): string =>
  fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')

test('intensity defaults to 100 and rounds or clamps stored values to the step', () => {
  assert.equal(DEFAULT_COLOR_INTENSITY, 100)
  assert.equal(COLOR_INTENSITY_STEP, 5)
  assert.equal(MIN_COLOR_INTENSITY_MULTIPLIER, 0.35)
  assert.equal(normalizeColorIntensity(undefined), 100)
  assert.equal(normalizeColorIntensity(null), 100)
  assert.equal(normalizeColorIntensity(''), 100)
  assert.equal(normalizeColorIntensity('not-a-number'), 100)
  assert.equal(normalizeColorIntensity('62'), 60)
  assert.equal(normalizeColorIntensity(140), 100)
  assert.equal(normalizeColorIntensity(-5), 0)
  assert.equal(normalizeColorIntensity(55), 55)
  assert.equal(normalizeColorIntensity(53), 55)
  assert.equal(normalizeColorIntensity(52), 50)
})

test('100 is the certified identity and lower intensities mute only the accent', () => {
  for (const face of FACES) {
    for (const tint of TINTS) {
      const base = tintVars(tint.id, face)
      const full = tintVars(tint.id, face, 100)
      const mid = tintVars(tint.id, face, 50)
      const soft = tintVars(tint.id, face, 0)
      assert.deepEqual(full, base, `${face}/${tint.id} at 100 must equal the certified tint`)
      assert.equal(
        full.accent,
        face === 'light' ? tint.light : tint.dark,
        `${face}/${tint.id} 100 must paint the certified value`
      )
      assert.deepEqual(
        Object.keys(full).sort(),
        ['accent', 'accentGlow', 'accentHover', 'accentRgb', 'accentSubtle'],
        'tintVars only owns the accent family'
      )
      assert.equal(
        soft.accentRgb,
        hexToRgb(soft.accent).join(', '),
        `${face}/${tint.id} accentRgb must follow the muted accent`
      )
      assert.match(soft.accentSubtle, new RegExp(`^rgba\\(${soft.accentRgb}, `))
      assert.match(soft.accentGlow, new RegExp(`^rgba\\(${soft.accentRgb}, `))

      if (tint.id === 'silver') {
        assert.ok(
          hslSaturation(soft.accent) <= hslSaturation(full.accent),
          `${face}/silver stays neutral as intensity drops`
        )
        assert.ok(hslSaturation(soft.accent) < 15, `${face}/silver stays near-achromatic`)
      } else {
        assert.notEqual(mid.accent, full.accent, `${face}/${tint.id} mutes at 50`)
        assert.notEqual(soft.accent, full.accent, `${face}/${tint.id} mutes at 0`)
        assert.notEqual(soft.accent, mid.accent, `${face}/${tint.id} keeps muting toward 0`)
        assert.ok(
          hslSaturation(soft.accent) < hslSaturation(full.accent),
          `${face}/${tint.id} saturation drops at 0`
        )
      }

      for (const intensity of [0, 50, 100]) {
        const vars = tintVars(tint.id, face, intensity)
        const ink = INK[face]
        const fill = contrast(vars.accent, ink)
        assert.ok(
          fill >= 4.5,
          `${face}/${tint.id}/${intensity} fill carries its label at ${fill.toFixed(2)}:1`
        )
        const hover = contrast(vars.accentHover, ink)
        assert.ok(
          hover >= 4.5,
          `${face}/${tint.id}/${intensity} hover carries its label at ${hover.toFixed(2)}:1`
        )
        assert.ok(
          luminance(vars.accentHover) >= luminance(vars.accent) - 1e-9,
          `${face}/${tint.id}/${intensity} hover must not be darker than the base`
        )
        for (const surface of SURFACES[face]) {
          const ratio = contrast(vars.accent, surface)
          const certified = contrast(full.accent, surface)
          assert.ok(
            ratio >= 4.5,
            `${face}/${tint.id}/${intensity} text on ${surface} is ${ratio.toFixed(2)}:1`
          )
          assert.ok(
            Math.abs(ratio - certified) <= 0.15,
            `${face}/${tint.id}/${intensity} drifts from certified contrast on ${surface}`
          )
        }
      }
    }
  }
})

test('applyTintVars mutes the accent family while branding and pin fill stay readable', () => {
  for (const face of ['dark', 'grayscale', 'light'] as const) {
    for (const tint of TINTS) {
      const full = new Map<string, string>()
      const soft = new Map<string, string>()
      for (const [written, intensity] of [
        [full, 100],
        [soft, 0]
      ] as const) {
        const target: TintTarget = {
          style: {
            setProperty: (name, value) => written.set(name, value),
            removeProperty: (name) => written.delete(name)
          }
        }
        applyTintVars(target, tint.id, face, 'pin', intensity)
        assert.ok(written.get('--pin-primary-fill'), `${face}/${tint.id} pin fill missing`)
        assert.ok(
          contrast('#ffffff', written.get('--pin-primary-fill')!) >= 4.5,
          `${face}/${tint.id}/${intensity} pin primary fill must clear 4.5:1 under white`
        )
      }
      assert.equal(soft.get('--pin-accent'), tintVars(tint.id, face, 0).accent)
      if (tint.id !== 'silver') {
        assert.notEqual(soft.get('--pin-accent'), full.get('--pin-accent'))
      }
      for (const [key, value] of full) {
        if (!key.startsWith('--brand-')) continue
        assert.equal(soft.get(key), value, `${face}/${tint.id} ${key} must not scale`)
      }
    }
  }
})

test('swatches follow the active theme and live intensity', () => {
  for (const face of FACES) {
    for (const tint of TINTS) {
      for (const intensity of [0, 50, 100]) {
        assert.equal(
          tintSwatchColor(tint.id, face, intensity),
          tintVars(tint.id, face, intensity).accent,
          `${face}/${tint.id}/${intensity} swatch must match the rendered accent`
        )
      }
      if (tint.id !== 'silver') {
        assert.notEqual(
          tintSwatchColor(tint.id, face, 0),
          tintSwatchColor(tint.id, face, 100),
          `${face}/${tint.id} swatch must change with intensity`
        )
      }
    }
  }
})

test('settings and onboarding share the intensity contract in every shipped language', () => {
  const expectedTitles: Record<string, string> = {
    en: 'Accent Intensity',
    es: 'Intensidad de acento',
    de: 'Akzentintensität',
    fr: 'Intensité de l’accent',
    it: 'Intensità dell’accento',
    pt: 'Intensidade do acento'
  }
  for (const [language, title] of Object.entries(expectedTitles)) {
    const catalog = JSON.parse(readSource(`src/shared/locales/${language}.json`))
    const general = catalog.settings.general
    assert.equal(general.intensity, title, `${language} intensity title`)
    for (const key of ['intensityHint', 'intensityRow', 'intensitySoft', 'intensityMax']) {
      assert.ok(
        typeof general[key] === 'string' && general[key].trim().length > 0,
        `${language} is missing ${key}`
      )
    }
  }

  const appearance = readSource('src/renderer/src/components/settings/AppearanceSettingsTab.tsx')
  assert.match(appearance, /TINTS\.map/)
  assert.match(appearance, /tintSwatchColor\(tint\.id, local\.theme, intensity\)/)
  assert.match(
    appearance,
    /local\.tint === tint\.id && \(\s*<Check size=\{14\} className="tint-check"/
  )
  assert.match(appearance, /type="range"[\s\S]*?min=\{0\}[\s\S]*?max=\{100\}[\s\S]*?step=\{5\}/)
  assert.match(appearance, /t\.settings\.general\.intensity/)
  assert.match(appearance, /t\.settings\.general\.intensityRow/)
  assert.match(appearance, /t\.settings\.general\.intensitySoft/)
  assert.match(appearance, /t\.settings\.general\.intensityMax/)
  assert.ok(
    appearance.indexOf('t.settings.general.tintHint') <
      appearance.indexOf('className="tint-picker"'),
    'tint helper must sit under the title, above the swatches'
  )
  const firstCard = appearance.slice(
    appearance.indexOf('<div className="settings-card">'),
    appearance.indexOf('<div className="settings-card">') + appearance.length
  )
  const cardA = firstCard.slice(0, firstCard.indexOf('<div className="settings-card">', 1))
  assert.ok(cardA.includes('theme-picker'), 'theme row lives in the appearance card')
  assert.ok(cardA.includes('tint-picker'), 'tint row lives in the appearance card')
  assert.ok(
    cardA.includes('id="settings-accent-intensity"'),
    'intensity slider lives in the same card as theme and tint'
  )
  assert.ok(
    cardA.indexOf('tint-picker') < cardA.indexOf('settings-accent-intensity'),
    'intensity slider sits below the tint row'
  )
  assert.ok(
    appearance.indexOf('t.settings.general.themeHint') <
      appearance.indexOf('className="theme-picker"'),
    'theme helper must sit under the title, above the cards'
  )

  const onboarding = readSource('src/renderer/src/components/OnboardingWizard.tsx')
  const start = onboarding.indexOf('className="onboarding-appearance"')
  assert.ok(start >= 0, 'onboarding theme and tint share a card')
  const card = onboarding.slice(start, onboarding.indexOf('{step === 2 &&', start))
  assert.match(card, /onboarding-themegrid/)
  assert.match(card, /onboarding-tintgrid/)
  assert.match(card, /t\.settings\.general\.theme/)
  assert.match(card, /t\.settings\.general\.themeHint/)
  assert.match(card, /t\.settings\.general\.tint/)
  assert.match(card, /t\.settings\.general\.tintHint/)
  assert.match(card, /tintSwatchColor\(\s*settings\.tint,\s*id,\s*settings\.colorIntensity\s*\)/)
  assert.match(
    card,
    /tintSwatchColor\(\s*tint\.id,\s*settings\.theme,\s*settings\.colorIntensity\s*\)/
  )
  assert.match(card, /settings\.tint === tint\.id && \(\s*<Check/)
  assert.ok(
    card.indexOf('t.settings.general.tintHint') < card.indexOf('onboarding-tintgrid'),
    'onboarding tint helper must sit under the title, above the swatches'
  )

  const css = readSource('src/renderer/src/styles/global.css')
  assert.match(
    css,
    /\.tint-check\s*\{[^}]*position:\s*absolute;[^}]*inset:\s*0;[^}]*margin:\s*auto;/s
  )
})

test('accent intensity reaches every window and the pre-paint mirror', () => {
  const app = readSource('src/renderer/src/App.tsx')
  assert.match(
    app,
    /applyTint\(document\.documentElement, settings\.tint, settings\.theme \|\| 'dark', intensity\)/
  )
  assert.match(app, /localStorage\.setItem\('cyberfeeds-intensity'/)

  const settingsPanel = readSource('src/renderer/src/components/SettingsPanel.tsx')
  assert.match(settingsPanel, /st\.general\.intensity/)
  assert.match(settingsPanel, /st\.general\.intensityHint/)

  const notifier = readSource('src/renderer/notifier/App.tsx')
  assert.match(
    notifier,
    /applyTintVars\(document\.documentElement, tint, theme, '', intensity \?\? 100\)/
  )
  assert.match(notifier, /applyNotifierTheme\(theme, tint, colorIntensity\)/)

  const tray = readSource('src/renderer/tray/TrayMenu.tsx')
  assert.match(
    tray,
    /applyTintVars\(document\.documentElement, next\.tint, theme, 'tray', next\.colorIntensity\)/
  )

  const pin = readSource('src/renderer/tray-pin/TrayPinTip.tsx')
  assert.match(pin, /state\.colorIntensity/)

  const mainTray = readSource('src/main/tray.ts')
  assert.match(mainTray, /colorIntensity: normalizeColorIntensity\(settings\.colorIntensity\)/)

  const notifications = readSource('src/main/notifications.ts')
  assert.match(notifications, /colorIntensity: normalizeColorIntensity\(intensity\)/)

  const pinMain = readSource('src/main/tray-pin-tip.ts')
  assert.match(pinMain, /colorIntensity: normalizeColorIntensity\(settings\.colorIntensity\)/)
  assert.match(pinMain, /colorIntensity: normalizeColorIntensity\(intensity\)/)

  const preload = readSource('src/preload/index.ts')
  assert.match(
    preload,
    /onNotifierTheme: \(cb: \(theme: string, tint: string, colorIntensity: number\)/
  )
})
