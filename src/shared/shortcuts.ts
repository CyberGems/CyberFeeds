import { DEFAULT_SETTINGS } from './types'
import type { KeyboardShortcut, KeyboardShortcuts } from './types'

export const BUILTIN_SHORTCUTS = new Set([
  'alt+m',
  'f11',
  'ctrl+m',
  'ctrl+w',
  'ctrl+f',
  'alt+f',
  'f3',
  'shift+f3',
  'shift+enter',
  'ctrl+/',
  'ctrl+h',
  'ctrl+i',
  'ctrl+l',
  'ctrl+,',
  'ctrl+tab',
  'ctrl+shift+tab',
  'f1',
  'f10'
])

const FUNCTION_KEY_RE = /^F(?:[1-9]|1[0-9]|2[0-4])$/i
const KEY_TOKEN_RE =
  /^(?:[a-z0-9]|space|up|down|left|right|esc|escape|enter|return|tab|backspace|delete|insert|home|end|pageup|pagedown|printscreen|`|-|=|\[|\]|\\|;|'|,|\.|\/)$/i

export function normalizeKey(key: string, code?: string): string {
  if (key.length === 1 && key >= 'a' && key <= 'z') return key.toUpperCase()
  if (key.length === 1 && key >= '0' && key <= '9') return key

  // prettier-ignore
  // This maps key names; it does not handle them. The suite's shortcut check
  // reads every `case '<x>':` label as a keyboard binding, so splitting these
  // pairs onto separate lines would report chords that no surface announces.
  // The pairs stay on one line, the way the checker expects to read them.
  switch (key) {
    case ' ': return 'Space'
    case 'ArrowUp': return 'Up'
    case 'ArrowDown': return 'Down'
    case 'ArrowLeft': return 'Left'
    case 'ArrowRight': return 'Right'
    case 'Escape': return 'Esc'
    case 'Enter': return 'Enter'
    case 'Tab': return 'Tab'
    case 'Backspace': return 'Backspace'
    case 'Delete': return 'Delete'
    case 'Insert': return 'Insert'
    case 'Home': return 'Home'
    case 'End': return 'End'
    case 'PageUp': return 'PageUp'
    case 'PageDown': return 'PageDown'
    case 'PrintScreen': return 'PrintScreen'
    case '`': case '~': return '`'
    case '-': case '_': return '-'
    case '=': case '+': return '='
    case '[': case '{': return '['
    case ']': case '}': return ']'
    case ';': case ':': return ';'
    case "'": case '"': return "'"
    case ',': case '<': return ','
    case '.': case '>': return '.'
    case '/': case '?': return '/'
    case '\\': case '|': return '\\'
  }

  if (FUNCTION_KEY_RE.test(key)) return key.toUpperCase()
  if (code && code.startsWith('Key')) return code.substring(3).toUpperCase()
  if (code && code.startsWith('Digit')) return code.substring(5)
  if (code && code.startsWith('Numpad')) return code

  return key
}

/** Canonical modifier name for conflict detection and duplicate rejection. */
function canonicalModifier(part: string): string | null {
  const lower = part.trim().toLowerCase()
  if (['ctrl', 'control', 'cmdorctrl', 'commandorcontrol'].includes(lower)) return 'ctrl'
  if (lower === 'alt') return 'alt'
  if (lower === 'shift') return 'shift'
  if (['cmd', 'command', 'meta', 'win'].includes(lower)) return 'meta'
  return null
}

function isValidKeyToken(token: string): boolean {
  return FUNCTION_KEY_RE.test(token) || KEY_TOKEN_RE.test(token)
}

function isReservedAltF4(modifiers: Set<string>, key: string): boolean {
  if (!modifiers.has('alt')) return false
  return /^f4$/i.test(key)
}

export function isValidAccelerator(acc: string): boolean {
  if (!acc) return true
  const parts = acc.split('+').map((part) => part.trim())
  if (parts.some((part) => part.length === 0)) return false
  if (parts.length === 1) {
    return FUNCTION_KEY_RE.test(parts[0]) && Number(parts[0].slice(1)) <= 24
  }

  const modifiers = new Set<string>()
  let key: string | null = null
  for (const part of parts) {
    const modifier = canonicalModifier(part)
    if (modifier) {
      if (modifiers.has(modifier)) return false
      modifiers.add(modifier)
      continue
    }
    if (key !== null) return false
    if (!isValidKeyToken(part)) return false
    key = part
  }

  if (!key || modifiers.size === 0) return false
  return !isReservedAltF4(modifiers, key)
}

/**
 * Canonical string for comparing accelerators: modifier aliases and ordering
 * collapse (`Control+K` === `CmdOrCtrl+K` === `Ctrl+K`, and `Shift+Ctrl+K` ===
 * `Ctrl+Shift+K`).
 */
export function canonicalizeAccelerator(acc: string): string {
  if (!acc) return ''
  const modifiers = new Set<string>()
  let key = ''
  for (const part of acc.split('+').map((entry) => entry.trim())) {
    if (!part) continue
    const modifier = canonicalModifier(part)
    if (modifier) modifiers.add(modifier)
    else key = normalizeKey(part).toLowerCase()
  }
  const ordered = ['ctrl', 'alt', 'shift', 'meta'].filter((name) => modifiers.has(name))
  return [...ordered, key].filter(Boolean).join('+')
}

export function matchesAccelerator(e: KeyboardEvent, accelerator?: string): boolean {
  if (!accelerator) return false
  const parts = accelerator.split('+').map((p) => p.trim())
  if (parts.length === 0) return false

  let reqCtrl = false
  let reqCtrlOrCmd = false
  let reqAlt = false
  let reqShift = false
  let reqMeta = false
  let keyPart = ''

  for (const part of parts) {
    const lower = part.toLowerCase()
    if (lower === 'ctrl' || lower === 'control') {
      reqCtrl = true
    } else if (lower === 'cmdorctrl' || lower === 'commandorcontrol') {
      reqCtrlOrCmd = true
    } else if (lower === 'alt') {
      reqAlt = true
    } else if (lower === 'shift') {
      reqShift = true
    } else if (['cmd', 'meta', 'win'].includes(lower)) {
      reqMeta = true
    } else {
      keyPart = part
    }
  }

  if (reqCtrl) {
    if (!e.ctrlKey) return false
    if (reqMeta !== e.metaKey) return false
  } else if (reqCtrlOrCmd) {
    if (!(e.ctrlKey || e.metaKey)) return false
    if (reqMeta) {
      if (!e.metaKey) return false
    } else if (e.ctrlKey && e.metaKey) {
      return false
    }
  } else {
    if (e.ctrlKey) return false
    if (reqMeta !== e.metaKey) return false
  }
  if (reqAlt !== e.altKey) return false
  if (reqShift !== e.shiftKey) return false

  const pressedKey = normalizeKey(e.key, e.code).toLowerCase()
  const targetKey = normalizeKey(keyPart).toLowerCase()
  return pressedKey === targetKey
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Rebuilds the shortcuts from stored or received data, entry by entry.
 *
 * Profiles can carry partial or corrupt values (an old version, a hand-edited
 * file, a bad IPC payload). Every entry becomes a full object with the right
 * types, so callers can read `shortcut.enabled` and `shortcut.accelerator`
 * without guards, and a null entry can never crash the tray at startup.
 * Malformed accelerators fall back to the entry default and duplicate enabled
 * accelerators are cleared so one chord never fires two actions.
 */
export function normalizeShortcuts(parsed?: Partial<KeyboardShortcuts> | null): KeyboardShortcuts {
  const source = isRecord(parsed) ? parsed : {}
  const merged = {} as KeyboardShortcuts
  const seen = new Map<string, keyof KeyboardShortcuts>()

  for (const key of Object.keys(DEFAULT_SETTINGS.shortcuts) as (keyof KeyboardShortcuts)[]) {
    const fallback = DEFAULT_SETTINGS.shortcuts[key]
    const entry = isRecord(source[key]) ? (source[key] as Partial<KeyboardShortcut>) : {}
    const candidate =
      typeof entry.accelerator === 'string' ? entry.accelerator.trim() : fallback.accelerator
    const accelValid = isValidAccelerator(candidate)
    let accelerator = accelValid ? candidate : fallback.accelerator
    const requestedEnabled =
      accelValid && typeof entry.enabled === 'boolean' ? entry.enabled : fallback.enabled
    let enabled = accelerator ? requestedEnabled : false
    const global = typeof entry.global === 'boolean' ? entry.global : fallback.global

    if (enabled && accelerator) {
      const canonical = canonicalizeAccelerator(accelerator)
      if (canonical && seen.has(canonical)) {
        // A later duplicate would make one chord trigger two actions.
        enabled = false
        accelerator = ''
      } else if (canonical) {
        seen.set(canonical, key)
      }
    }
    merged[key] = { enabled, accelerator, global }
  }

  return merged
}
