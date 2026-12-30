import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import Database from 'better-sqlite3'
import { _electron as electron } from '@playwright/test'

let _sharp
function getSharp() {
  if (!_sharp) {
    const req = createRequire('C:/CyberGems/_Website/package.json')
    _sharp = req('sharp')
  }
  return _sharp
}

const languageRegistry = JSON.parse(
  fs.readFileSync(new URL('../src/shared/languages.json', import.meta.url), 'utf8')
)
const themeRegistry = JSON.parse(
  fs.readFileSync(new URL('../src/shared/themes.json', import.meta.url), 'utf8')
)
const SUPPORTED_LANGS = languageRegistry.languages.map((language) => language.code)
const LANG_LABELS = Object.fromEntries(
  languageRegistry.languages.map((language) => [language.code, language.nativeName])
)
const THEMES = themeRegistry.themes

const SHOT_ASSETS_DIR = path.resolve(import.meta.dirname, 'shot-assets')

function loadShotAssetDataUrl(filename) {
  const fullPath = path.join(SHOT_ASSETS_DIR, filename)
  const buf = fs.readFileSync(fullPath)
  return `data:image/jpeg;base64,${buf.toString('base64')}`
}

function buildFaviconDataUrls(feeds) {
  const specs = [
    { bg: '#0891b2', accent: '#67e8f9', shape: 'bars' },
    { bg: '#2563eb', accent: '#93c5fd', shape: 'orbit' },
    { bg: '#dc2626', accent: '#fecaca', shape: 'beacon' },
    { bg: '#d97706', accent: '#fde68a', shape: 'dial' },
    { bg: '#7c3aed', accent: '#ddd6fe', shape: 'grid' },
    { bg: '#059669', accent: '#a7f3d0', shape: 'serif' },
    { bg: '#0284c7', accent: '#bae6fd', shape: 'leaf' },
    { bg: '#db2777', accent: '#fbcfe8', shape: 'dots' },
    { bg: '#0f766e', accent: '#99f6e4', shape: 'pulse' },
    { bg: '#4f46e5', accent: '#c7d2fe', shape: 'chip' },
    { bg: '#b45309', accent: '#fed7aa', shape: 'shield' },
    { bg: '#15803d', accent: '#bbf7d0', shape: 'ring' }
  ]

  const glyphs = {
    bars: (c) =>
      `<rect x="16" y="18" width="32" height="6" rx="3" fill="${c}"/><rect x="16" y="29" width="22" height="6" rx="3" fill="#fff" opacity="0.9"/><rect x="16" y="40" width="28" height="6" rx="3" fill="${c}" opacity="0.85"/>`,
    orbit: (c) =>
      `<circle cx="32" cy="32" r="14" fill="none" stroke="${c}" stroke-width="4"/><circle cx="32" cy="32" r="5" fill="#fff"/><circle cx="43" cy="23" r="4" fill="#fff"/>`,
    beacon: (c) =>
      `<path d="M27 46h10l-2-22h-6l-2 22z" fill="#fff"/><polygon points="22,22 42,22 32,14" fill="${c}"/><circle cx="32" cy="22" r="3.5" fill="${c}"/>`,
    dial: (c) =>
      `<circle cx="32" cy="32" r="14" fill="none" stroke="#fff" stroke-width="4"/><line x1="32" y1="32" x2="41" y2="23" stroke="${c}" stroke-width="4.5" stroke-linecap="round"/><circle cx="32" cy="32" r="3.5" fill="#fff"/>`,
    grid: (c) =>
      `<rect x="17" y="17" width="12" height="12" rx="3" fill="#fff"/><rect x="35" y="17" width="12" height="12" rx="3" fill="${c}"/><rect x="17" y="35" width="12" height="12" rx="3" fill="${c}"/><rect x="35" y="35" width="12" height="12" rx="3" fill="#fff" opacity="0.88"/>`,
    serif: (c) =>
      `<path d="M18 46h7l7-26 7 26h7" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/><line x1="23" y1="36" x2="41" y2="36" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`,
    leaf: (c) =>
      `<path d="M20 44c0-15 10-25 25-25 0 15-10 25-25 25z" fill="#fff" opacity="0.95"/><line x1="20" y1="44" x2="36" y2="28" stroke="${c}" stroke-width="3.5" stroke-linecap="round"/>`,
    dots: (c) =>
      `<circle cx="24" cy="26" r="6" fill="#fff"/><circle cx="40" cy="26" r="6" fill="${c}"/><circle cx="32" cy="40" r="6" fill="#fff" opacity="0.9"/>`,
    pulse: (c) =>
      `<polyline points="14,34 23,34 28,20 35,44 40,28 45,34 50,34" fill="none" stroke="#fff" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="28" cy="20" r="3" fill="${c}"/>`,
    chip: (c) =>
      `<rect x="21" y="21" width="22" height="22" rx="4" fill="none" stroke="#fff" stroke-width="3.8"/><rect x="27" y="27" width="10" height="10" rx="2" fill="${c}"/>`,
    shield: (c) =>
      `<path d="M32 14l15 6v12c0 10-6.5 16.5-15 19-8.5-2.5-15-9-15-19V20l15-6z" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><circle cx="32" cy="31" r="4.5" fill="${c}"/>`,
    ring: (c) =>
      `<circle cx="32" cy="32" r="14" fill="none" stroke="#fff" stroke-width="4.5" stroke-dasharray="60 28" stroke-linecap="round"/><circle cx="32" cy="32" r="5" fill="${c}"/>`
  }

  return feeds.map((_, i) => {
    const spec = specs[i % specs.length]
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect x="2" y="2" width="60" height="60" rx="14" fill="${spec.bg}"/><rect x="2" y="2" width="60" height="60" rx="14" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="2"/>${glyphs[spec.shape](spec.accent)}</svg>`
    return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`
  })
}

function parseArgs(argv) {
  const opts = {
    out: 'test-results/shots',
    langs: ['en', 'es'],
    themes: [...THEMES],
    onlyExtras: false
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--out' && argv[i + 1]) opts.out = argv[++i]
    else if (arg === '--only-extras') opts.onlyExtras = true
    else if (arg === '--langs' && argv[i + 1]) {
      opts.langs = argv[++i]
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter((s) => SUPPORTED_LANGS.includes(s))
    } else if (arg === '--themes' && argv[i + 1]) {
      opts.themes = argv[++i]
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter((s) => THEMES.includes(s))
    }
  }
  if (!opts.langs.length)
    throw new Error(`No valid languages specified. Supported: ${SUPPORTED_LANGS.join(', ')}`)
  if (!opts.themes.length)
    throw new Error(`No valid themes specified. Supported: ${THEMES.join(', ')}`)
  return opts
}

async function waitForMainWindow(app) {
  for (let attempt = 0; attempt < 100; attempt++) {
    for (const win of app.windows()) {
      const url = win.url()
      if (url.endsWith('/index.html') && !url.includes('/tray') && !url.includes('/notifier')) {
        await win.waitForLoadState('domcontentloaded')
        return win
      }
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  const page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  return page
}

async function configureBounds(app, width = 1280, height = 800) {
  await app.evaluate(
    ({ BrowserWindow }, dims) => {
      const win = BrowserWindow.getAllWindows().find((w) => {
        if (w.isDestroyed()) return false
        const url = w.webContents.getURL()
        return url.endsWith('/index.html') && !url.includes('/tray') && !url.includes('/notifier')
      })
      if (!win) return
      win.setSize(dims.width, dims.height)
      win.center()
      win.show()
    },
    { width, height }
  )
}

async function resetReaderScroll(page) {
  await page.evaluate(() => {
    const scroller = document.querySelector('.viewer-content')
    if (scroller) scroller.scrollTop = 0
  })
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))
      )
  )
}

async function assertNoBrandHover(page, contextLabel) {
  await page.evaluate(() => {
    const active = document.activeElement
    if (active && typeof active.closest === 'function' && active.closest('.topbar-brand')) {
      active.blur()
    }
  })
  const hovered = await page.evaluate(() => Boolean(document.querySelector('.topbar-brand:hover')))
  if (hovered) {
    throw new Error(`Titlebar brand button remained hovered during ${contextLabel}`)
  }
}

async function capture(page, outDir, filename, meta, manifest) {
  const target = path.join(outDir, filename)
  // Park mouse outside interactive titlebar controls so the brand button is
  // never artificially highlighted and no hover tooltips leak into captures.
  await page.mouse.move(-10, -10)
  await page.waitForTimeout(250)
  await assertNoBrandHover(page, filename)
  await page.screenshot({ path: target })
  const stat = fs.statSync(target)
  manifest.push({ file: filename, ...meta, bytes: stat.size })
  console.log(`Captured ${filename} (${Math.round(stat.size / 1024)} KB)`)
}

// Seeded content is localized per capture language (SUITE-CAPTURES: sample
// text must match the capture language, not just the chrome).
const SEED_LOCALES = {
  en: {
    folders: ['Science & Arts', 'Design & Web', 'Technology'],
    feeds: [
      'Editorial Desk',
      'Science Weekly',
      'North Beacon',
      'Audio Workbench',
      'Design Weekly',
      'Typography Lab',
      'Indie Web Notes',
      'Color Craft',
      'Systems Daily',
      'Hardware Review',
      'Security Brief',
      'Open Source Journal'
    ],
    searchTerm: 'weekly',
    featuredTitle: 'Balanced lighting for creative desks and curved monitors',
    articles: [
      {
        feedIdx: 0,
        minutesAgo: 18,
        title: 'Balanced lighting for creative desks and curved monitors',
        author: 'Elena Navarro',
        snippet:
          'How warm bias lighting behind an ultrawide display lowers eye fatigue during long evening sessions without washing out dark interfaces.',
        thumbKey: 'hero',
        starred: 1,
        read: 0,
        hasVideo: 0,
        body: `
<p>Working in front of a bright ultrawide display after sunset creates a steep contrast ratio between the panel and the wall behind it. When the room drops below thirty lux, the pupil constantly adjusts between the luminous grid in front of you and the dark perimeter around the desk. Placing a steady, high-CRI bias light behind the monitor smooths that transition and keeps dark UI surfaces legible without inviting glare.</p>
<p>Unlike decorative RGB strips aimed directly at the viewer, studio-grade bias illumination sits parallel to the rear wall and targets a neutral brightness of roughly ten percent of peak display luminance. In practice, a warm amber to neutral white band between 2700K and 3500K complements walnut desks and matte charcoal walls while keeping skin tones and color palettes perceptually grounded during late editing passes.</p>
<h2>Three adjustments that immediately reduce fatigue</h2>
<ul>
  <li><strong>Match luminance, not wattage:</strong> Set the wall glow just bright enough that the monitor bezel no longer feels like a harsh glowing frame against pitch darkness.</li>
  <li><strong>Diffuse across curved geometry:</strong> Use a soft silicone diffuser channel mounted eight to ten centimeters inward from the outer edge so the arc of the display illuminates the plaster evenly.</li>
  <li><strong>Keep reflective objects clear:</strong> Ceramic mugs, glossy keycaps, and brushed aluminum stands catch stray top-down spotlights, so angle desk lamps below eye level.</li>
</ul>
<blockquote>A calm workspace is rarely about adding more light. It is about removing sudden contrast jumps between the screen you read and the room you inhabit.</blockquote>
<p>After calibrating the background wall, revisit your reading theme. Slightly off-white surfaces in daylight modes and layered slate tones in dark themes hold their perceived depth much better once ambient glare is gone. Reviewers who test color tokens on both bright mornings and dim evenings consistently report fewer false positives when judging saturation and border subtlety.</p>
<p>For compact desks, indirect lighting also frees valuable surface area where a heavy articulated lamp base would otherwise crowd the keyboard tray. Pair a low-voltage rear strip with a matte desk mat and quiet mechanical switches, and the entire desk shifts from a bright cockpit into a focused studio built for unhurried reading, writing, and visual critique.</p>
<p>Small environmental decisions compound over thousands of hours. Before replacing a monitor or chasing higher peak nits, measure the wall two feet behind it: fixing the surround often delivers a larger comfort gain than any hardware upgrade on the desk.</p>`.trim()
      },
      {
        feedIdx: 1,
        minutesAgo: 52,
        title: 'Chromatic optics: how glass prisms reveal color drift on OLED displays',
        author: 'Dr. Marcos Silva',
        snippet:
          'A compact bench experiment using a flint glass prism and dark slate helps spot subtle subpixel imbalances before finalizing color profiles.',
        thumbKey: 'optics',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: `
<p>Spectrophotometers remain the gold standard for calibrating reference displays, yet visual optics demonstrations still expose defects that raw delta-E averages smooth over. By routing a narrow collimated white beam through a precision optical prism resting on matte slate stone, designers can inspect how spectral peaks spread across cyan, amber, and violet bands with immediate clarity.</p>
<p>Modern OLED panels emit narrow RGB wavelengths that look strikingly vivid head-on, while shifting slightly in tint at oblique viewing angles. Side-by-side prism comparisons show why deep blues and warm ambers diverge faster than neutral midtones when driving a subpixel array at low brightness.</p>
<blockquote>Seeing light separate on stone reminds us that digital color spaces are polite approximations of continuous physics.</blockquote>
<p>In studio workflows, combining brief optical checks with software LUT verification helps catch banded gradients in dark themes before they reach readers or print proofs.</p>`.trim()
      },
      {
        feedIdx: 2,
        minutesAgo: 125,
        link: 'https://www.youtube.com/watch?v=cGbN0rthB3c',
        title: 'Restoring a century-old coastal beacon on the North Sea',
        author: 'Soren Lindqvist',
        snippet:
          'Behind the scenes with the maritime crew replacing weathered lantern glass and preserving the original basalt seawall at dawn.',
        thumbKey: 'lighthouse',
        starred: 0,
        read: 0,
        hasVideo: 1,
        body: `
<p>Built on dark basalt cliffs above the North Sea, this red-and-white coastal beacon has guided trawlers through autumn fog for more than a hundred years. In this documentary episode, structural engineers climb the narrow iron spiral staircase at first light to align the restored brass lantern carriage and verify its sweep angle against modern harbour charts.</p>
<h2>Chapters</h2>
<ul>
  <li><strong>00:00</strong> Dawn arrival along the basalt seawall</li>
  <li><strong>02:18</strong> Inspecting weathered cast-iron lantern frames</li>
  <li><strong>05:45</strong> Aligning the Fresnel lens and brass drive gear</li>
  <li><strong>09:12</strong> First calibrated sweep across the misty channel</li>
</ul>
<p>Rather than replacing original panels with modern composites, the crew fabricated matching seals and hand-painted each horizontal stripe with breathable mineral coatings engineered for sub-zero winter gales.</p>`.trim()
      },
      {
        feedIdx: 3,
        minutesAgo: 185,
        title: 'Designing a silent desktop DAC enclosure from milled aluminum',
        author: 'Daniela Ortiz',
        snippet:
          'Balancing passive thermal dissipation, crisp knurled rotary encoders, and RFI shielding in a compact matte black desktop chassis.',
        thumbKey: 'workbench',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: `
<p>Desktop audio gear lives inches from keyboards, studio monitors, and laptop chargers, which means mechanical solidity matters just as much as circuit topology. Our latest prototype pairs a compact matte black PCB with three weighted aluminum rotary knobs machined to a 0.05 mm tolerance on the cutting mat workbench.</p>
<p>Removing cooling fans forced a disciplined layout: high-current voltage regulators bolt straight to the underside floorplate, while braided balanced cables route cleanly away from the analog output stage to keep the noise floor inaudible even on sensitive planar headphones.</p>
<p>Early listening sessions confirm that weighted tactile damping transforms volume adjustments from an afterthought into a calm physical ritual.</p>`.trim()
      },
      {
        feedIdx: 4,
        minutesAgo: 250,
        title: 'Why 65-character measure still governs comfortable long-form reading',
        author: 'Claire Bennett',
        snippet:
          'Wide monitors invite sprawling paragraphs, yet disciplined line length and generous leading consistently boost comprehension and speed.',
        starred: 1,
        read: 0,
        hasVideo: 0,
        body: '<p>Typography research across print and desktop screens repeatedly lands in the same sweet spot: fifty-five to seventy characters per line. Beyond that range, readers lose track of the next line on the return sweep.</p><p>Modern focus readers pair a capped central column with 1.65 line height so long technical essays remain inviting from the opening headline to the final footnote.</p>'
      },
      {
        feedIdx: 8,
        minutesAgo: 340,
        title: 'Local-first SQLite indexes that keep desktop feeds instant at 50k items',
        author: 'Tomas Herrera',
        snippet:
          'Composite WAL indexes over deleted state, publication timestamp, and video metadata eliminate frame drops in virtualized lists.',
        starred: 0,
        read: 1,
        hasVideo: 0,
        body: '<p>Desktop feed readers accumulate tens of thousands of historical posts remarkably fast. Running SQLite in WAL mode with covering indexes on unread status and publication date lets background polling insert batches without blocking UI scrolls.</p><p>Pair indexed queries with row virtualization and even years of archived reading stay snappy on modest laptops.</p>'
      },
      {
        feedIdx: 7,
        minutesAgo: 470,
        title: 'Warm off-white surfaces: calibrating contrast for daylight themes',
        author: 'Nadia Patel',
        snippet:
          'Replacing harsh pure-white backgrounds with gentle tinted paper tones reduces glare while keeping cyan and amber badges vibrant.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Light themes fail most often when they simply invert dark hex codes onto blinding #FFFFFF backgrounds. Stepping down to warm off-white surfaces preserves crisp legibility while letting shadows and subtle hairlines define hierarchy.</p><p>Accent inks also need lower lightness in daylight mode so small unread counters stay sharp without straining the eye.</p>'
      },
      {
        feedIdx: 11,
        minutesAgo: 610,
        title: 'Portable OPML workflows for migrating RSS libraries across machines',
        author: 'Henrik Lind',
        snippet:
          'Keeping folder taxonomy intact with clean OPML exports and scheduled local JSON backups that never depend on a cloud account.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Subscriptions are personal knowledge graphs worth owning in plain text. Regular OPML exports capture your folder structure cleanly, while local JSON snapshots preserve starred stories, reading state, and mute rules.</p><p>Moving between workstations becomes a two-minute import instead of a weekend rebuilding lists from scratch.</p>'
      },
      {
        feedIdx: 5,
        minutesAgo: 740,
        title: 'Variable serif optical sizes in modern desktop reading engines',
        author: 'Hannah Brooks',
        snippet:
          'How optical sizing axes tighten headline tracking while keeping compact UI body copy sturdy at 14 pixels.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Variable fonts allow a single typeface file to render delicate display serifs alongside sturdy small-text cuts for body paragraphs.</p>'
      },
      {
        feedIdx: 6,
        minutesAgo: 880,
        title: 'Small personal blogs are reviving calm chronological web publishing',
        author: 'Leo Martin',
        snippet:
          'Independent writers are trading algorithmic timelines for lightweight Atom feeds and thoughtful monthly essays.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>A quiet resurgence of hand-crafted HTML sites proves readers still prize predictable feeds with zero popups or tracking pixels.</p>'
      },
      {
        feedIdx: 9,
        minutesAgo: 1020,
        title: 'Testing matte glass coatings against overhead studio lamps',
        author: 'Maya Chen',
        snippet:
          'Micro-etched display textures cut specular reflections in half without sacrificing fine typographic sharpness.',
        starred: 0,
        read: 1,
        hasVideo: 0,
        body: '<p>Recent matte display coatings balance haze and clarity far better than older grain-heavy anti-glare films.</p>'
      },
      {
        feedIdx: 10,
        minutesAgo: 1180,
        title: 'Zero-telemetry desktop security: auditing outbound feed fetches',
        author: 'David Novak',
        snippet:
          'Isolating RSS parsers in dedicated worker threads keeps untrusted markup safely separated from application chrome.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Sanitizing article HTML before rendering and constraining image protocols prevents common feed-borne tracking leaks.</p>'
      },
      {
        feedIdx: 0,
        minutesAgo: 1320,
        title: 'Notes on quiet interfaces and predictable keyboard navigation',
        author: 'Elena Navarro',
        snippet:
          'Consistent single-key navigation and searchable shortcut sheets let power readers skim hundreds of posts smoothly.',
        starred: 0,
        read: 1,
        hasVideo: 0,
        body: '<p>Great desktop tools reward muscle memory by honoring familiar bindings across panels, tabs, and modal dialogs.</p>'
      },
      {
        feedIdx: 1,
        minutesAgo: 1490,
        title: 'Measuring twilight sky color temperature across northern latitudes',
        author: 'Dr. Marcos Silva',
        snippet:
          'Field log readings show blue-hour shifts unfolding three times slower along coastal winter horizons.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Long northern twilights offer a natural laboratory for studying gradual luminance transitions on human circadian comfort.</p>'
      },
      {
        feedIdx: 2,
        minutesAgo: 1620,
        title: 'Field recording storm acoustics from concrete sea walls',
        author: 'Soren Lindqvist',
        snippet:
          'Hydrophone and stereo condenser setups capturing low-frequency swell resonance before winter gales arrive.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Wind-shielded omni microphones tucked behind harbour parapets reveal crisp coastal texture beneath deep surf rumble.</p>'
      },
      {
        feedIdx: 3,
        minutesAgo: 1760,
        title: 'Solder mask finishes that keep prototype boards legible on camera',
        author: 'Daniela Ortiz',
        snippet:
          'Matte charcoal boards absorb overhead studio glare so copper traces and silkscreen callouts stay razor sharp.',
        starred: 0,
        read: 1,
        hasVideo: 0,
        body: '<p>Switching from glossy green to matte dark solder masks makes bench inspection and editorial photography far cleaner.</p>'
      },
      {
        feedIdx: 4,
        minutesAgo: 1920,
        title: 'Restoring rhythm to multi-panel split views with crisp hairlines',
        author: 'Claire Bennett',
        snippet:
          'Subtle one-pixel borders separate navigation, feed lists, and active prose without adding visual box clutter.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Balanced panel spacing guides attention straight from folder badges to the active article headline.</p>'
      },
      {
        feedIdx: 5,
        minutesAgo: 2050,
        title: 'Why tabular numerals belong in every unread counter and timestamp',
        author: 'Hannah Brooks',
        snippet:
          'Fixed-width digits prevent badge jitter while live polling updates sidebar counts in the background.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Enabling tabular lining figures aligns vertical columns of unread counts and dates effortlessly.</p>'
      },
      {
        feedIdx: 6,
        minutesAgo: 2190,
        title: 'Archiving favorite longreads offline with clean PDF print sheets',
        author: 'Leo Martin',
        snippet:
          'Dedicated print stylesheets strip chrome and preserve headings, quotes, authors, and page numbers.',
        starred: 0,
        read: 1,
        hasVideo: 0,
        body: '<p>Exporting an illustrated essay to PDF keeps permanent citations handy even when the original URL moves.</p>'
      },
      {
        feedIdx: 8,
        minutesAgo: 2340,
        title: 'Scheduling background feed polls only while the window is unfocused',
        author: 'Tomas Herrera',
        snippet:
          'Keeping the reading list steady during active reading sessions avoids accidental row shifts under your cursor.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Thoughtful refresh timing prevents unread items from jumping down the viewport mid-sentence.</p>'
      },
      {
        feedIdx: 9,
        minutesAgo: 2510,
        title: 'Machining low-profile mechanical keyboard cases from anodized walnut',
        author: 'Maya Chen',
        snippet:
          'Comparing acoustic dampening between felt desk mats, brass switch plates, and hand-rubbed hardwood frames.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Combining dense hardwood bases with silicone gaskets produces a muted, pleasant typing pitch suited to shared studios.</p>'
      },
      {
        feedIdx: 10,
        minutesAgo: 2680,
        title: 'Filtering noisy RSS keywords without muting essential releases',
        author: 'David Novak',
        snippet:
          'Pairing priority star badges with quiet mute rules keeps desktop notifications calm and genuinely actionable.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Keyword filters turn high-volume software feeds into concise release alerts tailored to your actual workflow.</p>'
      }
    ]
  },
  es: {
    folders: ['Ciencia y arte', 'Diseño y web', 'Tecnología'],
    feeds: [
      'Estudio Editorial',
      'Ciencia semanal',
      'Faro del Norte',
      'Taller de Audio',
      'Diseño semanal',
      'Laboratorio Tipográfico',
      'Web independiente',
      'Taller Cromático',
      'Pulso tecnológico',
      'Laboratorio de hardware',
      'Resumen de seguridad',
      'Revista de código abierto'
    ],
    searchTerm: 'semanal',
    featuredTitle: 'Iluminación equilibrada para escritorios creativos y monitores curvos',
    articles: [
      {
        feedIdx: 0,
        minutesAgo: 18,
        title: 'Iluminación equilibrada para escritorios creativos y monitores curvos',
        author: 'Elena Navarro',
        snippet:
          'Cómo una luz de sesgo cálida detrás de una pantalla ultrapanorámica reduce la fatiga visual en sesiones nocturnas sin lavar los temas oscuros.',
        thumbKey: 'hero',
        starred: 1,
        read: 0,
        hasVideo: 0,
        body: `
<p>Trabajar frente a un monitor ultrapanorámico luminoso después del atardecer genera un contraste brusco entre el panel y la pared posterior. Cuando la habitación cae por debajo de treinta lux, la pupila se adapta sin descanso entre la cuadrícula brillante y el perímetro oscuro del escritorio. Colocar una luz de sesgo estable y de alto índice cromático detrás de la pantalla suaviza esa transición y mantiene legibles las interfaces oscuras sin provocar reflejos.</p>
<p>A diferencia de las tiras decorativas orientadas hacia quien lee, la iluminación de estudio apunta de forma paralela a la pared y mantiene un brillo neutro cercano al diez por ciento de la luminancia máxima del monitor. En la práctica, un tono ámbar suave entre 2700K y 3500K acompaña la madera de nogal y los muros mate en gris carbón, preservando una percepción equilibrada del color durante revisiones tardías.</p>
<h2>Tres ajustes que reducen la fatiga al instante</h2>
<ul>
  <li><strong>Equilibra luminancia, no potencia:</strong> Ajusta el halo trasero lo justo para que el bisel del monitor deje de sentirse como un marco agresivo en la oscuridad.</li>
  <li><strong>Difunde sobre geometría curva:</strong> Usa un canal difusor de silicona montado a ocho o diez centímetros del borde para que el arco de la pantalla bañe el muro con suavidad.</li>
  <li><strong>Despeja superficies reflectantes:</strong> Tazas cerámicas, teclas brillantes y soportes de aluminio captan focos cenitales; orienta las lámparas por debajo de la línea de visión.</li>
</ul>
<blockquote>Un escritorio sereno rara vez consiste en añadir más luz, sino en eliminar los saltos bruscos de contraste entre la pantalla que lees y el espacio donde habitas.</blockquote>
<p>Una vez calibrada la pared posterior, vuelve a revisar tus temas de lectura. Las superficies cálidas fuera del blanco puro en modo claro y los grises pizarra estratificados en modo oscuro ganan mucha profundidad en cuanto desaparece el deslumbramiento ambiental. Quienes prueban tokens de color tanto de día como de noche detectan menos falsos positivos al juzgar saturación y bordes.</p>
<p>En escritorios compactos, la iluminación indirecta también libera espacio valioso donde una lámpara articulada ocuparía media superficie útil. Al combinar una tira trasera regulable con un tapete mate y un teclado mecánico silencioso, el puesto de trabajo pasa de ser un panel brillante a un estudio tranquilo pensado para leer, escribir y editar con calma.</p>
<p>Las decisiones ambientales pequeñas se acumulan tras miles de horas. Antes de cambiar de monitor o buscar más brillo pico, observa la pared detrás de él: cuidar el entorno suele ofrecer una mejora de comodidad mucho mayor que cualquier cambio de hardware.</p>`.trim()
      },
      {
        feedIdx: 1,
        minutesAgo: 52,
        title: 'Óptica cromática: cómo los prismas revelan la deriva de color en pantallas OLED',
        author: 'Dr. Marcos Silva',
        snippet:
          'Un experimento compacto con un prisma de vidrio sobre pizarra mate ayuda a detectar desequilibrios de subpíxel antes de fijar perfiles.',
        thumbKey: 'optics',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: `
<p>Los espectrofotómetros siguen siendo la referencia para calibrar pantallas profesionales, pero las demostraciones ópticas todavía revelan matices que los promedios delta-E ocultan. Al proyectar un haz blanco colimado a través de un prisma de vidrio sobre pizarra mate, se aprecia al instante cómo se reparten los picos espectrales en cian, ámbar y violeta.</p>
<p>Los paneles OLED modernos emiten bandas RGB muy estrechas que lucen vibrantes de frente, aunque varían ligeramente de tinte en ángulos oblicuos. La dispersión física muestra por qué los azules profundos y los ámbares cálidos se separan antes que los tonos medios a bajo brillo.</p>
<blockquote>Observar cómo se separa la luz sobre la piedra recuerda que los espacios digitales de color son aproximaciones elegantes de la física continua.</blockquote>
<p>En flujos editoriales, combinar comprobaciones ópticas con perfiles LUT evita bandas visibles en degradados oscuros antes de publicar.</p>`.trim()
      },
      {
        feedIdx: 2,
        minutesAgo: 125,
        link: 'https://www.youtube.com/watch?v=cGbN0rthB3c',
        title: 'Restaurando un faro costero centenario frente al mar del Norte',
        author: 'Soren Lindqvist',
        snippet:
          'Entre bastidores con el equipo marítimo que reemplaza el cristal de la linterna y preserva el dique de basalto al amanecer.',
        thumbKey: 'lighthouse',
        starred: 0,
        read: 0,
        hasVideo: 1,
        body: `
<p>Levantado sobre acantilados de basalto frente al mar del Norte, este faro rojo y blanco ha guiado a los barcos entre la niebla durante más de cien años. En este episodio documental, los ingenieros ascienden la estrecha escalera metálica al alba para alinear la linterna de latón restaurada y comprobar el alcance del haz con las cartas náuticas actuales.</p>
<h2>Capítulos</h2>
<ul>
  <li><strong>00:00</strong> Llegada al amanecer por el dique de basalto</li>
  <li><strong>02:18</strong> Inspección de los marcos de hierro fundido</li>
  <li><strong>05:45</strong> Ajuste de la lente Fresnel y el mecanismo de latón</li>
  <li><strong>09:12</strong> Primer barrido calibrado sobre el canal brumoso</li>
</ul>
<p>En vez de sustituir las piezas históricas por compuestos modernos, el equipo fabricó juntas equivalentes y repintó cada franja horizontal con recubrimientos minerales transpirables pensados para tormentas invernales.</p>`.trim()
      },
      {
        feedIdx: 3,
        minutesAgo: 185,
        title: 'Diseñando una carcasa silenciosa para DAC de escritorio en aluminio mecanizado',
        author: 'Daniela Ortiz',
        snippet:
          'Equilibrando disipación pasiva, mandos giratorios moleteados y blindaje contra interferencias en un chasis negro mate compacto.',
        thumbKey: 'workbench',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: `
<p>El equipo de audio de escritorio convive a centímetros del teclado, los monitores y los cargadores, de modo que la solidez mecánica importa tanto como el circuito. Nuestro prototipo une una placa PCB negra mate con tres perillas giratorias de aluminio cepillado mecanizadas con tolerancia de 0,05 mm.</p>
<p>Prescindir de ventiladores obligó a cuidar cada ruta térmica: los reguladores apoyan directamente en la base inferior y el cableado trenzado balanceado se aleja de la etapa analógica para mantener un silencio absoluto incluso con auriculares sensibles.</p>
<p>Las primeras pruebas confirman que el tacto amortiguado convierte el ajuste de volumen en un gesto sereno y preciso.</p>`.trim()
      },
      {
        feedIdx: 4,
        minutesAgo: 250,
        title: 'Por qué las líneas de 65 caracteres siguen marcando el ritmo de lectura',
        author: 'Clara Benítez',
        snippet:
          'Los monitores anchos invitan a párrafos interminables, pero un ancho contenido y un buen interlineado mejoran la comprensión.',
        starred: 1,
        read: 0,
        hasVideo: 0,
        body: '<p>La investigación tipográfica en papel y pantalla coincide en un punto dulce: entre cincuenta y cinco y setenta caracteres por línea. Más allá de ese rango cuesta volver con precisión al inicio del siguiente renglón.</p><p>Los modos de lectura enfocada combinan columna centrada con interlineado 1,65 para mantener cómoda la lectura de principio a fin.</p>'
      },
      {
        feedIdx: 8,
        minutesAgo: 340,
        title: 'Índices SQLite locales que mantienen fluidas más de 50 mil entradas',
        author: 'Tomás Herrera',
        snippet:
          'Índices compuestos en modo WAL sobre estado de lectura, fecha y video eliminan saltos en listas virtualizadas.',
        starred: 0,
        read: 1,
        hasVideo: 0,
        body: '<p>Los lectores RSS acumulan decenas de miles de artículos con rapidez. Usar SQLite en modo WAL junto con índices dedicados permite insertar lotes en segundo plano sin bloquear el desplazamiento.</p><p>Combinado con virtualización de filas, incluso años de archivo se sienten ágiles en portátiles modestos.</p>'
      },
      {
        feedIdx: 7,
        minutesAgo: 470,
        title: 'Superficies cálidas en modo claro: calibrando el contraste sin deslumbrar',
        author: 'Nadia Pardo',
        snippet:
          'Sustituir el blanco puro por tonos papel suavemente matizados reduce el brillo y mantiene vivos los acentos cian y ámbar.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Los temas claros fallan cuando solo invierten colores oscuros sobre un blanco cegador. Bajar un punto hacia superficies cálidas mantiene la legibilidad y permite que las sombras definan la jerarquía.</p><p>Los acentos también requieren menor luminosidad para que las insignias pequeñas se distingan con claridad.</p>'
      },
      {
        feedIdx: 11,
        minutesAgo: 610,
        title: 'Flujos OPML portables para migrar bibliotecas RSS entre equipos',
        author: 'Henrik Lind',
        snippet:
          'Conserva la estructura de carpetas con exportaciones OPML limpias y copias locales JSON independientes de la nube.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Las suscripciones forman una biblioteca personal que merece conservarse en texto plano. Exportar en OPML mantiene tus carpetas intactas y las copias JSON guardan favoritos, lecturas y reglas de silencio.</p><p>Cambiar de ordenador pasa a ser una importación de dos minutos sin reconstruir listas desde cero.</p>'
      },
      {
        feedIdx: 5,
        minutesAgo: 740,
        title: 'Tamaños ópticos variables en motores de lectura modernos',
        author: 'Sofía Morales',
        snippet:
          'Cómo los ejes ópticos ajustan el trazo de los titulares sin perder firmeza en textos pequeños de interfaz.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Las fuentes variables permiten que un mismo archivo dibuje titulares refinados y párrafos muy legibles en 14 píxeles.</p>'
      },
      {
        feedIdx: 6,
        minutesAgo: 880,
        title: 'Los blogs personales recuperan la calma de la lectura cronológica',
        author: 'Leo Martín',
        snippet:
          'Autores independientes cambian los muros algorítmicos por feeds Atom ligeros y ensayos cuidados cada mes.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>El regreso de los sitios artesanales demuestra que seguimos valorando publicaciones claras sin ventanas invasivas ni rastreo.</p>'
      },
      {
        feedIdx: 9,
        minutesAgo: 1020,
        title: 'Probando recubrimientos mate frente a focos cenitales de estudio',
        author: 'Maya Chen',
        snippet:
          'Los acabados micrograbados reducen los reflejos especulares a la mitad sin restar nitidez tipográfica.',
        starred: 0,
        read: 1,
        hasVideo: 0,
        body: '<p>Los paneles mate actuales logran un equilibrio mucho más fino entre control de reflejos y claridad de texto.</p>'
      },
      {
        feedIdx: 10,
        minutesAgo: 1180,
        title: 'Seguridad sin telemetría: auditando descargas de feeds en segundo plano',
        author: 'David Novak',
        snippet:
          'Aislar el análisis RSS en hilos worker mantiene el contenido externo separado de la interfaz principal.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Sanitizar el HTML antes de renderizarlo y limitar protocolos evita filtraciones comunes y rastreadores ocultos.</p>'
      },
      {
        feedIdx: 0,
        minutesAgo: 1320,
        title: 'Interfaces silenciosas y navegación predecible con teclado',
        author: 'Elena Navarro',
        snippet:
          'Atajos consistentes y una hoja con búsqueda permiten recorrer cientos de artículos sin soltar las manos.',
        starred: 0,
        read: 1,
        hasVideo: 0,
        body: '<p>Las herramientas de escritorio bien pensadas respetan la memoria muscular entre paneles, pestañas y diálogos.</p>'
      },
      {
        feedIdx: 1,
        minutesAgo: 1490,
        title: 'Midiendo la temperatura de color del crepúsculo en latitudes nórdicas',
        author: 'Dr. Marcos Silva',
        snippet:
          'Registros de campo muestran transiciones tres veces más lentas a lo largo de horizontes costeros en invierno.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Los atardeceres largos del norte ofrecen un laboratorio natural para estudiar cambios graduales de luminancia.</p>'
      },
      {
        feedIdx: 2,
        minutesAgo: 1620,
        title: 'Grabación de campo de tormentas desde espigones de hormigón',
        author: 'Soren Lindqvist',
        snippet:
          'Hidrófonos y pares estéreo captando la resonancia grave del oleaje antes de la llegada del invierno.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Los micrófonos protegidos del viento tras los muros portuarios revelan texturas nítidas bajo el rugido del mar.</p>'
      },
      {
        feedIdx: 3,
        minutesAgo: 1760,
        title: 'Acabados mate en placas electrónicas para fotografía de laboratorio',
        author: 'Daniela Ortiz',
        snippet:
          'Las máscaras en carbón mate absorben el brillo cenital para dejar nítidas las pistas de cobre y serigrafías.',
        starred: 0,
        read: 1,
        hasVideo: 0,
        body: '<p>Pasar de barniz brillante a máscara oscura mate facilita tanto la inspección visual como las fotos editoriales.</p>'
      },
      {
        feedIdx: 4,
        minutesAgo: 1920,
        title: 'Recuperando el ritmo en vistas multipanel con líneas divisorias sutiles',
        author: 'Clara Benítez',
        snippet:
          'Bordes de un píxel separan carpetas, listas y lectura activa sin recargar la interfaz con cajas pesadas.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Un espaciado equilibrado lleva la mirada directamente desde los contadores hasta el titular activo.</p>'
      },
      {
        feedIdx: 5,
        minutesAgo: 2050,
        title: 'Por qué los números tabulares encajan en contadores y marcas de hora',
        author: 'Sofía Morales',
        snippet:
          'Dígitos de ancho fijo evitan saltos visuales cuando la actualización en segundo plano cambia los pendientes.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Activar numerales tabulares alinea columnas verticales de no leídos y fechas de forma impecable.</p>'
      },
      {
        feedIdx: 6,
        minutesAgo: 2190,
        title: 'Archivando ensayos largos sin conexión con exportación limpia a PDF',
        author: 'Leo Martín',
        snippet:
          'Hojas de impresión dedicadas conservan encabezados, citas, autor, fecha y numeración de páginas.',
        starred: 0,
        read: 1,
        hasVideo: 0,
        body: '<p>Exportar un artículo ilustrado a PDF mantiene tus referencias disponibles incluso si la URL original cambia.</p>'
      },
      {
        feedIdx: 8,
        minutesAgo: 2340,
        title: 'Programando actualizaciones solo cuando la ventana pierde el foco',
        author: 'Tomás Herrera',
        snippet:
          'Mantener quieta la lista mientras lees evita que las tarjetas salten bajo el puntero por accidente.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Elegir bien el momento de refresco evita perder el hilo en mitad de un párrafo interesante.</p>'
      },
      {
        feedIdx: 9,
        minutesAgo: 2510,
        title: 'Cajas de teclado mecánico en nogal mecanizado y acabado satinado',
        author: 'Maya Chen',
        snippet:
          'Comparando amortiguación acústica entre tapetes de fieltro, placas de latón y marcos de madera maciza.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Combinar madera densa con juntas de silicona ofrece un sonido grave y discreto ideal para estudios compartidos.</p>'
      },
      {
        feedIdx: 10,
        minutesAgo: 2680,
        title: 'Filtrando palabras ruidosas sin silenciar lanzamientos importantes',
        author: 'David Novak',
        snippet:
          'Combinar insignias de prioridad con reglas de silencio mantiene las notificaciones serenas y realmente útiles.',
        starred: 0,
        read: 0,
        hasVideo: 0,
        body: '<p>Los filtros por palabra clave convierten feeds muy activos en avisos breves adaptados a tu flujo diario.</p>'
      }
    ]
  }
}

/**
 * Fills the throwaway profile while the app is closed with realistic editorial
 * publications, authors, rich HTML bodies, offline photography thumbnails, and
 * a Video-badged coastal documentary entry.
 */
function seedProfile(dataDir, lang, photoAssets, faviconDataUrls) {
  const seed = SEED_LOCALES[lang] || SEED_LOCALES.en
  const db = new Database(path.join(dataDir, 'CyberFeeds.db'))
  const now = Date.now()

  const insertFolder = db.prepare('INSERT INTO folders (id, name, sortOrder) VALUES (?, ?, ?)')
  seed.folders.forEach((name, i) => {
    insertFolder.run(`cf-folder-${i}`, name, i)
  })

  const insertFeed = db.prepare(
    'INSERT INTO feeds (id, title, url, link, folderId, icon, errorCount, disabled) VALUES (?, ?, ?, ?, ?, ?, 0, 0)'
  )
  seed.feeds.forEach((title, i) => {
    insertFeed.run(
      `cf-feed-${i}`,
      title,
      `https://example.com/feed-${i}.xml`,
      'https://example.com',
      `cf-folder-${Math.min(seed.folders.length - 1, Math.floor(i / 4))}`,
      faviconDataUrls[i] || null
    )
  })

  const insertArticle = db.prepare(
    'INSERT INTO articles (id, feedId, title, link, pubDate, content, snippet, author, guid, thumbnail, read, starred, hasVideo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  )
  seed.articles.forEach((art, idx) => {
    const n = idx + 1
    const thumbnail = art.thumbKey ? photoAssets[art.thumbKey] : null
    insertArticle.run(
      `cf-article-${n}`,
      `cf-feed-${art.feedIdx}`,
      art.title,
      art.link || `https://example.com/article/${n}`,
      now - art.minutesAgo * 60_000,
      art.body,
      art.snippet,
      art.author,
      `cf-guid-${n}`,
      thumbnail,
      art.read ? 1 : 0,
      art.starred ? 1 : 0,
      art.hasVideo ? 1 : 0
    )
  })

  const appRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('app')
  const appSettings = appRow ? JSON.parse(appRow.value) : {}
  appSettings.autoFetchFullContent = false
  appSettings.autoPlayYouTube = false
  appSettings.showArticleThumbnails = true
  appSettings.userName = ''
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(
    'app',
    JSON.stringify(appSettings)
  )

  db.close()
}

/**
 * Refuses to publish pixels whose content does not match the running app
 * (SUITE-CAPTURES "Verify before saving"): three panels, feeds with unread
 * counts, open reader tabs, decoded editorial photography, Video badge, and
 * zero robotic placeholder strings.
 */
async function assertReaderScene(page) {
  const result = await page.evaluate(() => {
    const layout = document.querySelector('.app-layout')
    const sidebar = document.querySelector('.sidebar')
    const reader = document.querySelector('.article-reader-column')
    const feedRows = [...document.querySelectorAll('.sidebar-item')]
    const withBadge = feedRows.filter((e) => e.querySelector('.cyber-badge')).length
    const tabs = document.querySelectorAll('.article-tab[data-tab-id]').length
    const hero = document.querySelector('.reader-featured-image img')
    const listThumbs = [...document.querySelectorAll('.article-thumbnail img')].filter(
      (img) => img.complete && img.naturalWidth > 0
    ).length
    const videoBadges = document.querySelectorAll('.article-thumbnail-video-tag').length
    const text = document.body.innerText || ''
    const badPlaceholder = text.match(/\b(Fragmento \d+|Snippet \d+|nota \d+|note \d+)\b/i)

    if (!layout || !sidebar || !reader)
      return { ok: false, why: 'the three-panel layout is missing' }
    if (feedRows.length < 8)
      return { ok: false, why: 'the feed sidebar shows fewer than eight items' }
    if (withBadge < 5) return { ok: false, why: 'the feed sidebar shows no unread counts' }
    if (tabs < 4) return { ok: false, why: 'fewer than four reader tabs are open' }
    if (!hero || !hero.complete || hero.naturalWidth === 0)
      return { ok: false, why: 'the featured article shows no hero image' }
    if (listThumbs < 3)
      return { ok: false, why: `only ${listThumbs} article list thumbnails decoded (need >= 3)` }
    if (videoBadges < 1)
      return { ok: false, why: 'no Video badge visible on article list thumbnails' }
    if (badPlaceholder) return { ok: false, why: `placeholder text leaked: "${badPlaceholder[0]}"` }
    return { ok: true }
  })
  if (!result?.ok) throw new Error(`Capture assertion failed: ${result?.why || 'reader scene'}.`)
}

/**
 * Refuses to publish the Settings -> Appearance capture unless the dialog is
 * open on the Appearance tab, in the requested language, with the three theme
 * previews and the accent swatches rendered.
 */
async function assertSettingsAppearanceScene(page, lang, theme) {
  const localePath = path.resolve(
    import.meta.dirname,
    '..',
    'src',
    'shared',
    'locales',
    `${lang}.json`
  )
  const copy = JSON.parse(fs.readFileSync(localePath, 'utf8')).settings
  const state = await page.evaluate(() => {
    const panel = document.querySelector('.settings-panel[role="dialog"]')
    if (!panel) return { ok: false, why: 'the Settings dialog is not open' }
    return {
      ok: true,
      title: panel.querySelector('#settings-title')?.textContent?.trim() || '',
      activeTab:
        panel.querySelector('.settings-nav-btn.active .settings-nav-label')?.textContent?.trim() ||
        '',
      themeCount: panel.querySelectorAll('.theme-picker .theme-option[role="radio"]').length,
      activeTheme:
        panel
          .querySelector('.theme-picker .theme-option[aria-checked="true"] .theme-option-label')
          ?.textContent?.trim() || '',
      tintCount: panel.querySelectorAll('.tint-picker .tint-option[role="radio"]').length
    }
  })
  if (!state.ok) throw new Error(`Capture assertion failed: ${state.why}.`)
  if (state.title !== copy.title) {
    throw new Error(
      `Settings title failed for ${lang}: expected "${copy.title}", got "${state.title}"`
    )
  }
  const expectedTab = copy.tabs.appearance
  if (state.activeTab !== expectedTab) {
    throw new Error(
      `Settings tab failed for ${lang}: expected "${expectedTab}", got "${state.activeTab}"`
    )
  }
  const expectedTheme = copy.general.themes[theme]
  if (state.themeCount !== 3 || state.activeTheme !== expectedTheme) {
    throw new Error(
      `Theme picker failed for ${lang} (${theme}): ${state.themeCount} options, active "${state.activeTheme}", expected "${expectedTheme}"`
    )
  }
  if (state.tintCount < 10) {
    throw new Error(`Theme accent swatches missing for ${lang}: ${state.tintCount} rendered`)
  }
}

async function openSettingsAppearance(page) {
  await page.keyboard.press('Control+,')
  await page.locator('.settings-nav-btn').nth(1).waitFor({ state: 'visible' })
  await page.locator('.settings-nav-btn').nth(1).click()
  await page
    .locator('.theme-picker .theme-option[role="radio"]')
    .first()
    .waitFor({ state: 'visible' })
}

function buildBaseNotificationSettings(overrides = {}) {
  return {
    enabled: true,
    position: 'bottom-right',
    displayId: -1,
    marginX: 16,
    marginY: 16,
    maxWidth: 360,
    popupScale: 100,
    popupWidth: 500,
    maxHeight: 90,
    duration: 60000,
    fontSize: 13,
    opacity: 0.97,
    soundEnabled: false,
    soundFile: null,
    maxStack: 4,
    feedFilters: [],
    keywordFilters: [],
    snoozedUntil: null,
    snoozeMinutes: 30,
    openBehavior: 'app',
    displayMode: 'detailed',
    showThumbnails: true,
    preloadImages: true,
    disableOnFullscreen: true,
    closeOnViewInApp: false,
    alwaysPauseOnHover: true,
    historyLimit: 1000,
    ...overrides
  }
}

async function waitForNotifierPage(app) {
  for (let attempt = 0; attempt < 60; attempt++) {
    for (const win of app.windows()) {
      if (win.url().includes('/notifier')) {
        await win.waitForLoadState('domcontentloaded')
        return win
      }
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('Notifier BrowserWindow was not found')
}

async function captureNotifierStack(
  app,
  { items, notifSettings, lang, displayMode = 'detailed', theme = 'dark', zoom = 1, outPath }
) {
  const logicalW = notifSettings.popupWidth
  const winW = Math.round((logicalW + 16) * zoom) + 2
  const initialH = Math.round(980 * zoom)

  const notifierPage = await waitForNotifierPage(app)
  await app.evaluate(
    ({ BrowserWindow }, payload) => {
      const win = BrowserWindow.getAllWindows().find(
        (w) => !w.isDestroyed() && w.webContents.getURL().includes('/notifier')
      )
      if (!win) throw new Error('Notifier BrowserWindow missing in main process')
      win.webContents.setZoomFactor(payload.zoom)
      win.setPosition(20, 20)
      win.setSize(payload.winW, payload.initialH)
      win.showInactive()
      win.webContents.send(
        'notifier:stack',
        payload.items,
        payload.notifSettings,
        payload.lang,
        payload.items.length,
        payload.displayMode,
        payload.theme
      )
    },
    { zoom, winW, initialH, items, notifSettings, lang, displayMode, theme }
  )

  await notifierPage.waitForFunction(
    (expectedCount) => {
      const cards = document.querySelectorAll('.notif-card')
      if (cards.length !== expectedCount) return false
      const imgs = [...document.querySelectorAll('.notif-thumbnail img')]
      return imgs.every((img) => img.complete && img.naturalWidth > 0)
    },
    items.length,
    { timeout: 10000 }
  )
  await notifierPage.waitForTimeout(250)

  const metrics = await notifierPage.evaluate(() => {
    const root = document.querySelector('.notifier-root')
    const scrollArea = document.querySelector('.notif-scroll-area')
    if (!root || !scrollArea) return { cssHeight: 0, overflow: 0 }
    const headerBar = root.firstElementChild
    const headerH =
      headerBar && headerBar !== scrollArea ? headerBar.getBoundingClientRect().height : 0
    const cssHeight = Math.ceil(headerH + scrollArea.scrollHeight + 24)
    return {
      cssHeight,
      overflow: Math.max(0, scrollArea.scrollHeight - scrollArea.clientHeight)
    }
  })
  let finalH = Math.max(180, Math.ceil(metrics.cssHeight * zoom) + 16)
  for (let attempt = 0; attempt < 3; attempt++) {
    await app.evaluate(
      ({ BrowserWindow }, dims) => {
        const win = BrowserWindow.getAllWindows().find(
          (w) => !w.isDestroyed() && w.webContents.getURL().includes('/notifier')
        )
        if (!win) return
        win.setPosition(20, 20)
        win.setSize(dims.winW, dims.finalH)
      },
      { winW, finalH }
    )
    await notifierPage.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))
        )
    )
    await notifierPage.waitForTimeout(180)
    const overflow = await notifierPage.evaluate(() => {
      const scrollArea = document.querySelector('.notif-scroll-area')
      return scrollArea ? Math.max(0, scrollArea.scrollHeight - scrollArea.clientHeight) : 0
    })
    if (overflow <= 2) break
    finalH += Math.ceil((overflow + 16) * zoom)
  }
  await notifierPage.mouse.move(-10, -10)
  await notifierPage.waitForTimeout(200)

  const scrollOverflow = await notifierPage.evaluate(() => {
    const scrollArea = document.querySelector('.notif-scroll-area')
    return scrollArea ? Math.max(0, scrollArea.scrollHeight - scrollArea.clientHeight) : 0
  })
  if (scrollOverflow > 4) {
    throw new Error(
      `Notifier popup still overflows vertically by ${scrollOverflow}px (zoom=${zoom}, width=${logicalW}, finalH=${finalH})`
    )
  }

  const rawBuf = await notifierPage.screenshot({ omitBackground: true })
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find(
      (w) => !w.isDestroyed() && w.webContents.getURL().includes('/notifier')
    )
    if (!win || win.isDestroyed()) return
    win.webContents.send('notifier:clear')
    win.hide()
  })

  const sharp = getSharp()
  await sharp(rawBuf).trim().png().toFile(outPath)
  const meta = await sharp(outPath).metadata()
  return { width: meta.width, height: meta.height }
}

async function selectArticleCard(page, title) {
  const alreadyOpen = await page.evaluate(
    (expected) => (document.querySelector('.reader-title')?.textContent || '').trim() === expected,
    title
  )
  if (alreadyOpen) return

  const card = page.locator('.article-item', { hasText: title }).first()
  await card.scrollIntoViewIfNeeded()
  // Click the title area near the top of the card so the floating "N more below"
  // pill at the bottom of the list never intercepts the click.
  const titleEl = card.locator('.article-title').first()
  if (await titleEl.isVisible().catch(() => false)) {
    await titleEl.click()
  } else {
    await card.click({ position: { x: 80, y: 24 } })
  }
  await page.waitForFunction(
    (expected) => (document.querySelector('.reader-title')?.textContent || '').trim() === expected,
    title,
    { timeout: 10000 }
  )
}

async function captureExtraViews(app, page, lang, outDir, manifest, seed, photoAssets, favicons) {
  const rows = page.locator('.article-item[data-article-id]')

  // 1. YouTube video article view in three-panel dark layout.
  const ytTitle = seed.articles[2].title
  await selectArticleCard(page, ytTitle)
  await page
    .locator('.reader-youtube-thumbnail-wrapper img')
    .first()
    .waitFor({ state: 'visible', timeout: 10000 })
  await page.waitForFunction(() => {
    const img = document.querySelector('.reader-youtube-thumbnail-wrapper img')
    const play = document.querySelector('.reader-youtube-play-btn')
    return Boolean(img && img.complete && img.naturalWidth > 0 && play)
  })
  await resetReaderScroll(page)
  await page.waitForTimeout(200)
  await capture(
    page,
    outDir,
    `youtube-video-${lang}-dark.png`,
    { lang, theme: 'dark', view: 'youtube-video' },
    manifest
  )

  // 2. Two-panel layout (sidebar hidden, article list + Chromatic Optics reader).
  const opticsTitle = seed.articles[1].title
  await selectArticleCard(page, opticsTitle)
  await page.waitForTimeout(250)
  await page.keyboard.press('Control+l')
  await page.waitForTimeout(450)
  const sidebarHidden = await page.evaluate(() => !document.querySelector('.sidebar'))
  if (!sidebarHidden) {
    throw new Error(`two-panel layout assertion failed for ${lang}: sidebar is still visible`)
  }
  await page.waitForFunction(() => {
    const hero = document.querySelector('.reader-featured-image img')
    return Boolean(hero && hero.complete && hero.naturalWidth > 0)
  })
  await resetReaderScroll(page)
  await page.waitForTimeout(200)
  await capture(
    page,
    outDir,
    `two-panel-${lang}-dark.png`,
    { lang, theme: 'dark', view: 'two-panel' },
    manifest
  )

  // 3. Horizontal-split layout (two-panel -> one-panel -> horizontal-split).
  const workbenchTitle = seed.articles[3].title
  await selectArticleCard(page, workbenchTitle)
  await page.waitForTimeout(250)
  await page.keyboard.press('Control+l')
  await page.keyboard.press('Control+l')
  await page.waitForTimeout(500)
  const splitOk = await page.evaluate(() =>
    Boolean(
      document.querySelector('.main-area.horizontal-split') && document.querySelector('.sidebar')
    )
  )
  if (!splitOk) {
    throw new Error(`horizontal-split layout assertion failed for ${lang}`)
  }
  await page.waitForFunction(() => {
    const hero = document.querySelector('.reader-featured-image img')
    return Boolean(hero && hero.complete && hero.naturalWidth > 0)
  })
  await resetReaderScroll(page)
  await page.waitForTimeout(200)
  await capture(
    page,
    outDir,
    `horizontal-split-${lang}-dark.png`,
    { lang, theme: 'dark', view: 'horizontal-split' },
    manifest
  )

  // Restore three-panel layout so the loop stays predictable.
  await page.keyboard.press('Control+l')
  await page.waitForTimeout(400)
  await rows.nth(0).waitFor({ state: 'visible', timeout: 10000 })

  // 4. Real Electron notifier popups with images (bottom-right stack).
  const now = Date.now()
  const makeItem = (idx, minsAgo) => {
    const art = seed.articles[idx]
    return {
      id: `notif-shot-${idx + 1}`,
      feedId: `cf-feed-${art.feedIdx}`,
      feedName: seed.feeds[art.feedIdx],
      title: art.title,
      body: art.snippet,
      link: art.link || `https://example.com/article/${idx + 1}`,
      icon: favicons[art.feedIdx],
      thumbnail: photoAssets[art.thumbKey],
      articleId: `cf-article-${idx + 1}`,
      createdAt: now - minsAgo * 60_000,
      receivedAt: now - minsAgo * 60_000
    }
  }

  const notifMainPath = path.join(outDir, `notifications-${lang}-dark.png`)
  const mainDims = await captureNotifierStack(app, {
    items: [makeItem(0, 2), makeItem(1, 8)],
    notifSettings: buildBaseNotificationSettings({ popupWidth: 500, popupScale: 100 }),
    lang,
    displayMode: 'detailed',
    theme: 'dark',
    zoom: 1.0,
    outPath: notifMainPath
  })
  const mainStat = fs.statSync(notifMainPath)
  manifest.push({
    file: `notifications-${lang}-dark.png`,
    lang,
    theme: 'dark',
    view: 'notifications',
    bytes: mainStat.size
  })
  console.log(
    `Captured notifications-${lang}-dark.png (${mainDims.width}x${mainDims.height}, ${Math.round(mainStat.size / 1024)} KB)`
  )

  // 5. Real Electron notifier popups in two sizes/widths side by side.
  const narrowTmp = path.join(outDir, `_notif-narrow-${lang}.png`)
  const wideTmp = path.join(outDir, `_notif-wide-${lang}.png`)
  const narrowDims = await captureNotifierStack(app, {
    items: [makeItem(2, 4), makeItem(3, 14)],
    notifSettings: buildBaseNotificationSettings({ popupWidth: 360, popupScale: 85 }),
    lang,
    displayMode: 'detailed',
    theme: 'dark',
    zoom: 0.85,
    outPath: narrowTmp
  })
  const wideDims = await captureNotifierStack(app, {
    items: [makeItem(0, 2), makeItem(1, 8)],
    notifSettings: buildBaseNotificationSettings({ popupWidth: 560, popupScale: 105 }),
    lang,
    displayMode: 'detailed',
    theme: 'dark',
    zoom: 1.05,
    outPath: wideTmp
  })

  const sharp = getSharp()
  const gap = 42
  const canvasW = narrowDims.width + gap + wideDims.width
  const canvasH = Math.max(narrowDims.height, wideDims.height)
  const sizesPath = path.join(outDir, `notifications-sizes-${lang}-dark.png`)
  await sharp({
    create: {
      width: canvasW,
      height: canvasH,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    }
  })
    .composite([
      { input: narrowTmp, left: 0, top: canvasH - narrowDims.height },
      { input: wideTmp, left: narrowDims.width + gap, top: canvasH - wideDims.height }
    ])
    .png()
    .toFile(sizesPath)
  fs.rmSync(narrowTmp, { force: true })
  fs.rmSync(wideTmp, { force: true })
  const sizesStat = fs.statSync(sizesPath)
  manifest.push({
    file: `notifications-sizes-${lang}-dark.png`,
    lang,
    theme: 'dark',
    view: 'notifications-sizes',
    bytes: sizesStat.size
  })
  console.log(
    `Captured notifications-sizes-${lang}-dark.png (${canvasW}x${canvasH}, ${Math.round(sizesStat.size / 1024)} KB)`
  )
}

async function captureLang(lang, opts, outDir, manifest, photoAssets) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), `cyberfeeds-shots-${lang}-`))
  let app

  try {
    const env = { ...process.env, CYBERFEEDS_USER_DATA_DIR: dataDir }
    delete env.ELECTRON_RUN_AS_NODE

    app = await electron.launch({
      args: [path.resolve(import.meta.dirname, '..')],
      env
    })

    let page = await waitForMainWindow(app)
    await configureBounds(app, 1280, 800)

    // 1. Onboarding in target language + default theme.
    await page.locator('.onboarding-overlay').waitFor({ state: 'visible' })
    await page.locator('.onboarding-lang', { hasText: LANG_LABELS[lang] }).click()
    await page.locator('.onboarding-theme').nth(0).click()
    if (!opts.onlyExtras) {
      await capture(
        page,
        outDir,
        `onboarding-${lang}-dark.png`,
        { lang, theme: 'dark', view: 'onboarding' },
        manifest
      )
    }

    // Skip wizard -> reloads into reader UI.
    await page.locator('.onboarding-skip').click()
    await page.locator('.onboarding-overlay').waitFor({ state: 'hidden' })
    await page
      .locator('button.btn.btn-ghost.btn-icon.no-drag')
      .first()
      .waitFor({ state: 'visible' })
    await page.waitForTimeout(450)

    // 2. Seed the rich editorial library while the app is closed, then reopen.
    // Give the sidebar and article list comfortable reading widths so the
    // "+ Add Feed" / "+ Añadir feed" footer button stays compact and filter
    // pills stay readable.
    await page.evaluate(() => {
      localStorage.setItem('cyberfeeds-col-sidebar', '316')
      localStorage.setItem('cyberfeeds-col-articleList', '348')
    })
    const seed = SEED_LOCALES[lang] || SEED_LOCALES.en
    const faviconDataUrls = buildFaviconDataUrls(seed.feeds)
    await app.close()
    app = null

    seedProfile(dataDir, lang, photoAssets, faviconDataUrls)

    app = await electron.launch({
      args: [path.resolve(import.meta.dirname, '..')],
      env
    })
    page = await waitForMainWindow(app)
    await configureBounds(app, 1280, 800)
    const overlay = page.locator('.onboarding-overlay')
    if (await overlay.isVisible().catch(() => false)) {
      await page.locator('.onboarding-skip').click()
      await overlay.waitFor({ state: 'hidden' })
    }
    await page
      .locator('button.btn.btn-ghost.btn-icon.no-drag')
      .first()
      .waitFor({ state: 'visible', timeout: 10000 })
    const rows = page.locator('.article-item[data-article-id]')
    await rows.nth(0).waitFor({ state: 'visible', timeout: 10000 })
    await page.waitForTimeout(500)

    if (opts.onlyExtras) {
      // Open 4 supporting tabs first; captureExtraViews opens the YouTube
      // article (seed.articles[2]) once so it becomes the 5th active tab.
      for (const title of [
        seed.articles[4].title,
        seed.articles[3].title,
        seed.articles[1].title,
        seed.articles[0].title
      ]) {
        await selectArticleCard(page, title)
        await page.waitForTimeout(120)
      }
      await captureExtraViews(app, page, lang, outDir, manifest, seed, photoAssets, faviconDataUrls)
      return
    }

    // 2b. Welcome lounge before any article is selected (README welcome shot).
    await page.locator('.welcome-lounge').waitFor({ state: 'visible', timeout: 10000 })
    await capture(
      page,
      outDir,
      `welcome-${lang}-dark.png`,
      { lang, theme: 'dark', view: 'welcome' },
      manifest
    )

    // 2c. Sidebar feed search in action (wiki illustration).
    await page.locator('.sidebar-search-input').fill(seed.searchTerm)
    await page.waitForTimeout(450)
    const searchState = await page.evaluate((term) => {
      const feedEls = Array.from(document.querySelectorAll('[data-feed-id]'))
      const visible = feedEls.filter((el) => el.getBoundingClientRect().width > 0)
      return {
        visibleCount: visible.length,
        totalCount: feedEls.length,
        allVisibleMatch: visible.every((el) =>
          (el.textContent || '').toLowerCase().includes(term.toLowerCase())
        )
      }
    }, seed.searchTerm)
    if (!(
      searchState.visibleCount >= 1 &&
      searchState.visibleCount < seed.feeds.length &&
      searchState.allVisibleMatch
    )) {
      throw new Error(
        `Feed search scene failed for ${lang}: ${JSON.stringify(searchState)} (term ${seed.searchTerm})`
      )
    }
    await capture(
      page,
      outDir,
      `feed-search-${lang}-dark.png`,
      { lang, theme: 'dark', view: 'feed-search' },
      manifest
    )
    await page.locator('.sidebar-search-clear').click()
    await page.waitForTimeout(300)

    // Open 5 realistic article tabs with the featured hero article active last.
    for (const index of [4, 3, 2, 1]) {
      await rows.nth(index).click()
      await page.waitForTimeout(150)
    }
    await page.locator('.article-item', { hasText: seed.featuredTitle }).first().click()
    await page.waitForTimeout(500)

    // 3. Capture reader across requested themes + Settings -> Appearance on the first theme.
    for (const theme of opts.themes) {
      const themeIndex = THEMES.indexOf(theme)
      await openSettingsAppearance(page)
      await page.locator('.theme-picker .theme-option[role="radio"]').nth(themeIndex).click()
      await page.waitForTimeout(250)

      if (theme === opts.themes[0]) {
        await assertSettingsAppearanceScene(page, lang, theme)
        await capture(
          page,
          outDir,
          `settings-appearance-${lang}-${theme}.png`,
          { lang, theme, view: 'settings-appearance' },
          manifest
        )
      }

      await page.keyboard.press('Escape')
      await page.locator('.settings-nav-btn').first().waitFor({ state: 'hidden' })
      await page.waitForTimeout(550)
      await resetReaderScroll(page)
      await assertReaderScene(page)
      await capture(
        page,
        outDir,
        `reader-${lang}-${theme}.png`,
        { lang, theme, view: 'reader' },
        manifest
      )

      // Keyboard shortcuts sheet across every requested theme.
      const localePath = path.resolve(
        import.meta.dirname,
        '..',
        'src',
        'shared',
        'locales',
        `${lang}.json`
      )
      const shortcutsCopy = JSON.parse(fs.readFileSync(localePath, 'utf8')).shortcutsSheet
      await page.keyboard.press('Control+/')
      const shortcutsModal = page.locator('.shortcuts-sheet[role="dialog"]')
      await shortcutsModal.waitFor({ state: 'visible', timeout: 8000 })
      const shortcutsTitle = (await shortcutsModal.locator('h2').first().textContent())?.trim()
      if (shortcutsTitle !== shortcutsCopy.title) {
        throw new Error(
          `Shortcuts sheet title failed for ${lang}: expected "${shortcutsCopy.title}", got "${shortcutsTitle}"`
        )
      }
      const searchPlaceholder = await shortcutsModal
        .locator('.shortcuts-sheet-search input')
        .getAttribute('placeholder')
      if (searchPlaceholder !== shortcutsCopy.searchPlaceholder) {
        throw new Error(
          `Shortcuts search placeholder failed for ${lang}: expected "${shortcutsCopy.searchPlaceholder}", got "${searchPlaceholder}"`
        )
      }
      const shortcutGroups = await shortcutsModal.locator('.shortcuts-sheet-group').count()
      if (shortcutGroups < 5) {
        throw new Error(
          `Shortcuts sheet shows only ${shortcutGroups} groups for ${lang} (${theme})`
        )
      }
      await capture(
        page,
        outDir,
        `shortcuts-modal-${lang}-${theme}.png`,
        { lang, theme, view: 'shortcuts-modal' },
        manifest
      )
      await page.keyboard.press('Escape')
      await shortcutsModal.waitFor({ state: 'hidden', timeout: 5000 })

      // Single-panel focus reader on the dark theme (README reader shot).
      if (theme === 'dark') {
        await page.keyboard.press('Control+l')
        await page.keyboard.press('Control+l')
        await page.waitForTimeout(450)
        await page.locator('.article-item').first().waitFor({ state: 'hidden', timeout: 10000 })
        await resetReaderScroll(page)
        await page.waitForTimeout(150)
        await capture(
          page,
          outDir,
          `reader-focus-${lang}-dark.png`,
          { lang, theme, view: 'reader-focus' },
          manifest
        )
        await page.keyboard.press('Control+l')
        await page.keyboard.press('Control+l')
        await page.waitForTimeout(450)
        await captureExtraViews(
          app,
          page,
          lang,
          outDir,
          manifest,
          seed,
          photoAssets,
          faviconDataUrls
        )
      }
    }
  } finally {
    if (app) await app.close()
    fs.rmSync(dataDir, { recursive: true, force: true })
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const outDir = path.resolve(process.cwd(), opts.out)
  fs.mkdirSync(outDir, { recursive: true })

  const photoAssets = {
    hero: loadShotAssetDataUrl('hero-desk-lighting.jpg'),
    optics: loadShotAssetDataUrl('thumb-chromatic-optics.jpg'),
    lighthouse: loadShotAssetDataUrl('thumb-nordic-lighthouse.jpg'),
    workbench: loadShotAssetDataUrl('thumb-workbench-audio.jpg')
  }

  const manifest = []
  for (const lang of opts.langs) {
    await captureLang(lang, opts, outDir, manifest, photoAssets)
  }

  fs.writeFileSync(
    path.join(outDir, 'manifest.json'),
    JSON.stringify(
      { app: 'CyberFeeds', generatedAt: new Date().toISOString(), shots: manifest },
      null,
      2
    )
  )
  console.log(`Done: ${manifest.length} screenshots written to ${outDir}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
