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
const shortcutsModal = read('src/renderer/src/components/ShortcutsModal.tsx')
const shortcutsSheet = read('src/renderer/src/lib/shortcuts-sheet.ts')
const trayMenu = read('src/renderer/tray/TrayMenu.tsx')

const INVENTORY = [
  {
    chord: 'Ctrl+/',
    scope: 'open keyboard shortcuts sheet',
    source: app,
    anchors: [`e.key === '/'`, `activePanel: 'shortcuts'`]
  },
  {
    chord: 'Shortcuts sheet',
    scope: 'modal dialog with trap, Escape and backdrop close',
    source: shortcutsModal,
    anchors: [
      'role="dialog"',
      'aria-modal="true"',
      'data-dialog-open="true"',
      'useModalFocus<HTMLDivElement>(searchRef)',
      'useOverlayDismiss(onClose)',
      `event.key !== 'Escape'`,
      "setQuery('')"
    ]
  },
  {
    chord: 'Shortcuts sheet',
    scope: 'Help menu and tray Help menu entries',
    source: topBar,
    anchors: [`openPanel('shortcuts')`, 't.topBar.moreMenu.keyboardShortcuts']
  },
  {
    chord: 'Shortcuts sheet',
    scope: 'tray action reveals the main window before opening',
    source: tray,
    anchors: [`case 'shortcuts':`, `restoreMainWindow()`, `send('app:openShortcuts')`]
  },
  {
    chord: 'Shortcuts sheet',
    scope: 'tray menu item routes to the shortcuts action',
    source: trayMenu,
    anchors: [`runAction('shortcuts')`, `t.shortcuts`]
  },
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
  },
  {
    chord: 'Arrows/Home/End',
    scope: 'radio group roving focus (settings and onboarding)',
    source: keyboardNav,
    anchors: [
      'export function moveRadioGroupFocus',
      'export function radioTabIndex',
      'target.focus()'
    ]
  },
  {
    chord: 'Arrows/Home/End',
    scope: 'spatial radio grid (notification position monitor)',
    source: keyboardNav,
    anchors: ['export function moveGridRadioFocus', 'export function nextGridCellKey']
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

test('shortcuts sheet entries have labels in every shipped catalog', async () => {
  const registry = JSON.parse(read('src/shared/languages.json'))
  const codes = registry.languages.map((language) => language.code)
  const ids = [...shortcutsSheet.matchAll(/\{ id: '([^']+)', chords:/g)].map((m) => m[1])
  const groupIds = [...shortcutsSheet.matchAll(/^ {4}id: '([^']+)',$/gm)]
    .map((m) => m[1])
    .filter((id) => !ids.includes(id))
  assert.ok(ids.length > 10, 'shortcuts sheet should declare entries')
  for (const code of codes) {
    const catalog = JSON.parse(read(`src/shared/locales/${code}.json`))
    const sheet = catalog.shortcutsSheet
    assert.ok(sheet, `${code}.json missing shortcutsSheet`)
    for (const field of [
      'title',
      'subtitle',
      'close',
      'searchPlaceholder',
      'searchLabel',
      'clearSearch',
      'noResults',
      'noShortcut'
    ]) {
      assert.ok(
        typeof sheet[field] === 'string' && sheet[field].trim(),
        `${code}.json missing shortcutsSheet.${field}`
      )
    }
    for (const id of ids) {
      assert.ok(
        typeof sheet.items[id] === 'string' && sheet.items[id].trim(),
        `${code}.json missing shortcutsSheet.items.${id}`
      )
    }
    for (const id of groupIds) {
      assert.ok(
        typeof sheet.groups[id] === 'string' && sheet.groups[id].trim(),
        `${code}.json missing shortcutsSheet.groups.${id}`
      )
    }
  }
})
