import { execFileSync } from 'node:child_process'
// Minimal deterministic smoke check for CyberFeeds.
// Verifies that the repo still has its entry points and the core domain vocabulary.
import fs from 'node:fs'
import path from 'node:path'
import { findBrowserWindowOptions } from './lib/browser-window-scan.mjs'

// Release workflow hardening (SUITE-SECURITY.md section 6): pinned actions,
// build provenance, SBOM and reusable-workflow pins must stay in place.
execFileSync(process.execPath, ['scripts/check-release-workflow.mjs'], { stdio: 'inherit' })

const APP = path.basename(process.cwd())
const CHECKS = {
  CyberClock: {
    files: ['src-tauri/tauri.conf.json', 'src'],
    keywords: ['clock', 'timer', 'calendar']
  },
  CyberFeeds: {
    files: ['package.json', 'src'],
    keywords: ['rss', 'feed', 'youtube']
  },
  CyberFiles: {
    files: ['src-tauri/tauri.conf.json', 'src'],
    keywords: ['dual', 'pane', 'file']
  },
  CyberGo: {
    files: ['package.json', 'src'],
    keywords: ['reminder', 'agenda', 'task']
  },
  CyberLauncher: {
    files: ['package.json', 'src'],
    keywords: ['hotkey', 'launcher', 'terminal']
  },
  CyberManager: {
    files: ['Directory.Build.props', 'src'],
    keywords: ['process', 'task manager', 'compact']
  },
  CyberNotes: {
    files: ['package.json', 'src'],
    keywords: ['note', 'folder', 'floating']
  },
  CyberPaste: {
    files: ['src-tauri/tauri.conf.json', 'frontend'],
    keywords: ['clipboard', 'history', 'local'],
    walk: ['frontend', 'src-tauri', 'scripts']
  },
  CyberSnap: {
    files: ['Directory.Build.props', 'tests/CyberSnap.ResultTabs.Smoke'],
    keywords: ['capture', 'annotation', 'ocr']
  },
  CyberTray: {
    files: ['package.json', 'src'],
    keywords: ['hotspot', 'tray', 'shortcut']
  },
  CyberViewer: {
    files: ['package.json', 'main.js'],
    keywords: ['viewer', 'video', 'audio'],
    walk: ['.']
  },
  CyberWall: {
    files: ['Directory.Build.props', 'src'],
    keywords: ['firewall', 'mode', 'connection']
  }
}
const cfg = CHECKS[APP]
if (!cfg) {
  console.error(`No smoke config for ${APP}`)
  process.exit(1)
}

const problems = []
for (const rel of cfg.files) {
  if (!fs.existsSync(path.resolve(rel))) problems.push(`missing: ${rel}`)
}

const skip = new Set(['node_modules', 'dist', 'target', 'bin', 'obj', '.git', 'artifacts'])
const exts = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.cs',
  '.rs',
  '.json',
  '.html',
  '.css'
])
const chunks = []
function walk(dir, depth = 0) {
  if (depth > 8 || !fs.existsSync(dir)) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, depth + 1)
    else if (exts.has(path.extname(entry.name))) {
      // A file that cannot be read is skipped; the keyword scan is best-effort.
      try {
        chunks.push(fs.readFileSync(full, 'utf8'))
      } catch {
        /* unreadable file */
      }
    }
  }
}
for (const dir of cfg.walk ?? ['src', 'tests', 'src-tauri']) walk(dir)
const corpus = chunks.join('\n').toLowerCase()

for (const kw of cfg.keywords) {
  if (!corpus.includes(kw.toLowerCase())) problems.push(`missing keyword: ${kw}`)
}

if (fs.existsSync('package.json')) {
  try {
    const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'))
    if (!pkg.scripts?.build && !pkg.scripts?.dev && !pkg.scripts?.start)
      problems.push('package.json has no build/dev/start script')
  } catch (err) {
    problems.push(`invalid package.json: ${err.message}`)
  }
}

if (fs.existsSync('src-tauri/Cargo.toml')) {
  const cargo = fs.readFileSync('src-tauri/Cargo.toml', 'utf8')
  if (!cargo.includes('[package]')) problems.push('src-tauri/Cargo.toml has no [package] section')
}

if (!fs.existsSync('LICENSE')) problems.push('missing: LICENSE')

// A file that is both ignored and tracked is always a mistake: the ignore rule
// says it is generated, and git keeps shipping it anyway. Tracking generated
// output was undone twice in this suite, so this asks git for the whole class
// instead of naming one folder. It catches a build output that slipped into a
// commit, and a tracked file whose ignore rule was added later.
const trackedIgnored = execFileSync('git', ['ls-files', '-ci', '--exclude-standard'], {
  encoding: 'utf8'
})
  .split(/\r?\n/)
  .filter(Boolean)
for (const file of trackedIgnored) {
  problems.push(`file is ignored but still tracked: ${file} (run git rm -r --cached ${file})`)
}

if (problems.length) {
  console.error(`SMOKE FAIL ${APP}`)
  for (const problem of problems) console.error(` - ${problem}`)
  process.exit(1)
}
console.log(`SMOKE PASS ${APP} (${cfg.files.length} paths, ${cfg.keywords.length} keywords)`)

// Renderer isolation: every BrowserWindow must set sandbox: true and
// webSecurity: true explicitly. Relying on Electron's default is not
// compliance, and a `sandbox: false` here would let a compromised renderer
// read Node from the preload. The check walks every main-process file, so a
// new window created without the flags fails instead of shipping.
if (APP === 'CyberFeeds') {
  const mainDir = path.resolve('src/main')
  const windows = []
  const problems = []
  for (const entry of fs.readdirSync(mainDir)) {
    if (!entry.endsWith('.ts')) continue
    const source = fs.readFileSync(path.join(mainDir, entry), 'utf8')
    for (const body of findBrowserWindowOptions(source, entry)) {
      windows.push({ file: entry, body })
    }
  }
  if (windows.length === 0) problems.push('no BrowserWindow factories found in src/main')
  for (const win of windows) {
    if (!/sandbox:\s*true/.test(win.body))
      problems.push(`${win.file}: a BrowserWindow does not set sandbox: true`)
    if (!/webSecurity:\s*true/.test(win.body))
      problems.push(`${win.file}: a BrowserWindow does not set webSecurity: true`)
    if (!/contextIsolation:\s*true/.test(win.body))
      problems.push(`${win.file}: a BrowserWindow does not set contextIsolation: true`)
    if (!/nodeIntegration:\s*false/.test(win.body))
      problems.push(`${win.file}: a BrowserWindow does not set nodeIntegration: false`)
  }
  if (problems.length) {
    console.error('SMOKE FAIL renderer isolation (sandbox / webSecurity):')
    for (const problem of problems) console.error(` - ${problem}`)
    process.exit(1)
  }
  console.log(
    `SMOKE PASS every BrowserWindow sets sandbox: true (${windows.length} windows scanned)`
  )

  const topBarSource = fs.readFileSync(
    path.resolve('src/renderer/src/components/TopBar.tsx'),
    'utf8'
  )
  const flyoutMarkers = [
    'createPortal(',
    'topbar-help-flyout',
    'ref={menuPanelRef}',
    'ref={helpTriggerRef}',
    'const positionHelpFlyout = useCallback(',
    'helpFlyoutRef.current?.contains(e.target as Node)'
  ]
  const missingFlyout = flyoutMarkers.filter((m) => !topBarSource.includes(m))
  if (missingFlyout.length) {
    console.error(`SMOKE FAIL CyberFeeds More Help flyout wiring: ${missingFlyout.join(', ')}`)
    process.exit(1)
  }
  console.log('SMOKE PASS CyberFeeds More Help flyout wiring')
}

execFileSync(process.execPath, ['scripts/check-github-star.mjs'], { stdio: 'inherit' })
execFileSync(process.execPath, ['scripts/check-accent.mjs'], { stdio: 'inherit' })
execFileSync(process.execPath, ['--test', 'tests/keyboard-inventory.checks.mjs'], {
  stdio: 'inherit'
})
