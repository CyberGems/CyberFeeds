/**
 * Single source for the in-app keyboard shortcuts sheet. Every entry points to
 * a label under `shortcutsSheet.items` in the six shipped catalogs, and the
 * chords match the handlers that actually fire them (see the keyboard
 * inventory test, which pins each group to its dispatch site).
 */
export interface ShortcutSheetEntry {
  id: string
  /** One or more equivalent chords for the action, rendered as key chips. */
  chords: string[]
}

export interface ShortcutSheetGroup {
  id: string
  entries: ShortcutSheetEntry[]
}

export const SHORTCUTS_SHEET: ShortcutSheetGroup[] = [
  {
    id: 'general',
    entries: [
      { id: 'openSheet', chords: ['Ctrl+/'] },
      { id: 'moreMenu', chords: ['Alt+M'] },
      { id: 'settings', chords: ['Ctrl+,'] },
      { id: 'history', chords: ['Ctrl+H'] },
      { id: 'inbox', chords: ['Ctrl+I'] },
      { id: 'toggleLayout', chords: ['Ctrl+L'] },
      { id: 'about', chords: ['F1'] },
      { id: 'closeLayer', chords: ['Esc'] }
    ]
  },
  {
    id: 'tabs',
    entries: [
      { id: 'closeTab', chords: ['Ctrl+W'] },
      { id: 'nextTab', chords: ['Ctrl+Tab'] },
      { id: 'prevTab', chords: ['Ctrl+Shift+Tab'] }
    ]
  },
  {
    id: 'list',
    entries: [
      { id: 'listPrevious', chords: ['↑', 'K'] },
      { id: 'listNext', chords: ['↓', 'J'] },
      { id: 'listFirst', chords: ['Home'] },
      { id: 'listLast', chords: ['End'] },
      { id: 'markRead', chords: ['M'] },
      { id: 'openReader', chords: ['Enter'] },
      { id: 'deleteArticle', chords: ['Delete'] }
    ]
  },
  {
    id: 'search',
    entries: [
      { id: 'focusSearch', chords: ['Ctrl+F'] },
      { id: 'runSearch', chords: ['Enter'] },
      { id: 'clearSearchField', chords: ['Esc'] }
    ]
  },
  {
    id: 'viewer',
    entries: [
      { id: 'articleSearch', chords: ['Alt+F', 'F3'] },
      { id: 'nextMatch', chords: ['Enter', 'F3'] },
      { id: 'previousMatch', chords: ['Shift+Enter', 'Shift+F3'] },
      { id: 'closeArticleSearch', chords: ['Esc'] }
    ]
  }
]

/** Settings keys that hold the configurable/global shortcuts. */
export const CONFIGURABLE_SHORTCUT_IDS = ['showHide', 'notifications', 'settings', 'fetch'] as const
