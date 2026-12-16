// Static keyboard inventory guard (suite Keyboard Everywhere, layer 1).
// Pins the documented local shortcuts to their dispatch sites, scans for
// same-line two-positive-modifier chords (reserved for system-wide hotkeys;
// negated guards are the compliant shape and are stripped), and enumerates
// the global shortcut registration wiring. Runtime behaviour is covered by
// scripts/e2e-keyboard.mjs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')

const app = read('src/renderer/src/App.tsx')
const articleList = read('src/renderer/src/components/ArticleList.tsx')
const keyboardNav = read('src/renderer/src/lib/keyboard-nav.ts')
const modalFocus = read('src/renderer/src/hooks/useModalFocus.ts')
const ctxMenuKeyboard = read('src/renderer/src/hooks/useContextMenuKeyboard.ts')
const topBar = read('src/renderer/src/components/TopBar.tsx')
const settingsPanel = read('src/renderer/src/components/SettingsPanel.tsx')
const settingsShared = read('src/renderer/src/components/settings/shared.tsx')
const tray = read('src/main/tray.ts')

const INVENTORY = [
  {
    chord: 'Ctrl+F',
    scope: 'focus article search',
    source: app,
    anchors: [`e.key.toLowerCase() === 'f'`, `'input[data-article-search="true"]'`]
  },
  {
    chord: 'Ctrl+W',
    scope: 'close active tab',
    source: app,
    anchors: [`e.key.toLowerCase() === 'w'`, 'closeTab(activeTabId)']
  },
  {
    chord: 'Ctrl+Tab',
    scope: 'cycle tabs (convention chord, shift reverses)',
    source: app,
    anchors: [`e.key === 'Tab'`, 'setActiveTab(tabs[nextIdx].id)']
  },
  {
    chord: 'Escape',
    scope: 'layered close (dialogs defer, panel, then tab/article)',
    source: app,
    anchors: [
      `document.querySelector('[data-dialog-open], .selection-flyout')`,
      `'cf-settings-search-escape'`
    ]
  },
  {
    chord: 'Arrows/j/k/Home/End',
    scope: 'article list selection',
    source: articleList,
    anchors: [`const isNext = e.key === 'ArrowDown' || keyLower === 'j'`, 'selectByIndex(nextIdx)']
  },
  {
    chord: 'M',
    scope: 'toggle read on selected article',
    source: articleList,
    anchors: [`keyLower === 'm'`, 'markRead(targetId, !article.read)']
  },
  {
    chord: 'Enter',
    scope: 'open/focus reader (CFE-KB-001)',
    source: articleList,
    anchors: [`document.querySelector<HTMLElement>('.viewer-content')`]
  },
  {
    chord: 'Menu guard',
    scope: 'open menu owns its keys (CFE-KB-002)',
    source: articleList,
    anchors: [`e.target.closest('[role="menu"]')`]
  },
  {
    chord: 'Enter/Space',
    scope: 'activate role=button controls',
    source: keyboardNav,
    anchors: [`event.key !== 'Enter' && event.key !== ' '`]
  },
  {
    chord: 'Arrows/Home/End',
    scope: 'moveListFocus groups',
    source: keyboardNav,
    anchors: [`if (event.key === 'Home') next = 0`, 'items[next]?.focus()']
  },
  {
    chord: 'Tab trap',
    scope: 'modal focus trap and restore (CFE-KB-003)',
    source: modalFocus,
    anchors: ['const [previous] = useState', 'previous.focus()', 'active === last']
  },
  {
    chord: 'Arrows/Home/End/Escape',
    scope: 'context menu keyboard',
    source: ctxMenuKeyboard,
    anchors: ['items()[0]?.focus()', 'previouslyFocused.focus()']
  },
  {
    chord: 'Alt+M',
    scope: 'titlebar menu',
    source: topBar,
    anchors: [`e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === 'm'`]
  },
  {
    chord: 'Ctrl+F',
    scope: 'focus settings search',
    source: settingsPanel,
    anchors: [`e.key.toLowerCase() === 'f'`, 'focusSettingsSearch']
  },
  {
    chord: 'Recorder',
    scope: 'settings hotkey recorder refuses system-reserved chords',
    source: settingsShared,
    anchors: ['isSystemReserved']
  }
]

test('every documented local shortcut still exists at its dispatch site', () => {
  const missing = []
  for (const entry of INVENTORY) {
    for (const anchor of entry.anchors) {
      if (!entry.source.includes(anchor)) {
        missing.push(`${entry.chord} (${entry.scope}): missing anchor "${anchor}"`)
      }
    }
  }
  assert.deepEqual(missing, [])
})

test('no local handler requires two positive modifiers on one line', () => {
  const violations = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
        fs.readFileSync(full, 'utf8')
          .split(/\r?\n/)
          .forEach((line, index) => {
            const positives = line.replace(/!(?:event|e)\.(?:ctrlKey|altKey|shiftKey|metaKey)/g, '')
            if (
              /(?:ctrlKey|altKey|metaKey|shiftKey)\s*&&\s*(?:ctrlKey|altKey|metaKey|shiftKey)/.test(
                positives
              )
            ) {
              violations.push(`${path.relative(root, full)}:${index + 1}: ${line.trim()}`)
            }
          })
      }
    }
  }
  walk(path.join(root, 'src/renderer/src'))
  walk(path.join(root, 'src/main'))
  assert.deepEqual(violations, [])
})

test('global shortcut registration wiring stays enumerated', () => {
  for (const anchor of [
    'function registerGlobalShortcuts()',
    'globalShortcut.register(shortcuts.showHide.accelerator',
    'globalShortcut.register(shortcuts.settings.accelerator',
    'globalShortcut.unregister(accelerator)',
    'function unregisterGlobalShortcuts()'
  ]) {
    assert.ok(tray.includes(anchor), `tray.ts missing global shortcut anchor "${anchor}"`)
  }
})
