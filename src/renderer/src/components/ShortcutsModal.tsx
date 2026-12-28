import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Keyboard, Search, X } from 'lucide-react'
import { useTranslation } from '../hooks/useTranslation'
import { useOverlayDismiss } from '../hooks/useOverlayDismiss'
import { useModalFocus } from '../hooks/useModalFocus'
import { useSettingsStore } from '../store/settings.store'
import { CONFIGURABLE_SHORTCUT_IDS, SHORTCUTS_SHEET } from '../lib/shortcuts-sheet'

interface ShortcutsModalProps {
  onClose: () => void
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function KeyChips({ chord }: { chord: string }): JSX.Element {
  const parts = chord.split('+')
  return (
    <span className="shortcuts-sheet-chord">
      {parts.map((part, index) => (
        <span key={`${part}-${index}`} className="shortcuts-sheet-key-part">
          {index > 0 && (
            <span className="shortcuts-sheet-plus" aria-hidden="true">
              +
            </span>
          )}
          <kbd className="shortcuts-sheet-key">{part}</kbd>
        </span>
      ))}
    </span>
  )
}

export default function ShortcutsModal({ onClose }: ShortcutsModalProps): JSX.Element {
  const { t } = useTranslation()
  const settings = useSettingsStore((state) => state.settings)
  const copy = t.shortcutsSheet
  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const modalRef = useModalFocus<HTMLDivElement>(searchRef)
  const overlayDismiss = useOverlayDismiss(onClose)
  const titleId = useId()
  const needle = normalize(query.trim())

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      if (query.trim()) {
        setQuery('')
      } else {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [query, onClose])

  const dynamicEntries = useMemo(
    () =>
      CONFIGURABLE_SHORTCUT_IDS.map((id) => {
        const shortcut = settings.shortcuts[id]
        const accelerator = shortcut.enabled ? shortcut.accelerator.trim() : ''
        return {
          id,
          label: t.settings.keyboard.actions[id],
          chords: accelerator ? [accelerator] : [],
          empty: copy.noShortcut,
          scope: shortcut.global ? t.settings.keyboard.scopeGlobal : t.settings.keyboard.scopeApp
        }
      }),
    [settings.shortcuts, t, copy.noShortcut]
  )

  const groups = (() => {
    const staticGroups = SHORTCUTS_SHEET.map((group) => {
      const entries = group.entries
        .map((entry) => ({
          id: entry.id,
          label: copy.items[entry.id as keyof typeof copy.items],
          chords: entry.chords,
          empty: '',
          scope: ''
        }))
        .filter(
          (entry) =>
            !needle ||
            normalize(entry.label).includes(needle) ||
            entry.chords.some((chord) => normalize(chord).includes(needle))
        )
      return {
        id: group.id,
        label: copy.groups[group.id as keyof typeof copy.groups],
        entries
      }
    })
    const globalEntries = dynamicEntries.filter(
      (entry) =>
        !needle ||
        normalize(entry.label).includes(needle) ||
        normalize(entry.chords.join(' ')).includes(needle) ||
        normalize(entry.empty).includes(needle)
    )
    const all = [
      ...staticGroups,
      { id: 'global', label: copy.groups.global, entries: globalEntries }
    ]
    return all.filter((group) => group.entries.length > 0)
  })()

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (query) setQuery('')
      else onClose()
    }
  }

  return (
    <div className="modal-overlay" {...overlayDismiss}>
      <div
        ref={modalRef}
        className="modal shortcuts-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-dialog-open="true"
      >
        <div className="modal-header shortcuts-sheet-header">
          <span className="shortcuts-sheet-title-icon" aria-hidden="true">
            <Keyboard size={16} />
          </span>
          <div className="shortcuts-sheet-heading">
            <h2 id={titleId}>{copy.title}</h2>
            <p>{copy.subtitle}</p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label={copy.close}
          >
            <X size={15} />
          </button>
        </div>

        <div className="shortcuts-sheet-search" role="search">
          <div className="search-field">
            <Search size={14} aria-hidden="true" />
            <input
              ref={searchRef}
              type="search"
              data-focus-ring="none"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={copy.searchPlaceholder}
              aria-label={copy.searchLabel}
              autoComplete="off"
              spellCheck={false}
            />
            {query && (
              <button
                type="button"
                className="btn btn-ghost btn-icon shortcuts-sheet-clear"
                aria-label={copy.clearSearch}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setQuery('')
                  searchRef.current?.focus()
                }}
              >
                <X size={13} />
              </button>
            )}
            <span className="search-underline" aria-hidden="true" />
          </div>
        </div>

        <div className="shortcuts-sheet-body">
          {groups.length === 0 ? (
            <p className="shortcuts-sheet-empty">{copy.noResults}</p>
          ) : (
            groups.map((group) => (
              <section key={group.id} className="shortcuts-sheet-group" aria-label={group.label}>
                <h3>{group.label}</h3>
                <dl className="shortcuts-sheet-list">
                  {group.entries.map((entry) => (
                    <div key={entry.id} className="shortcuts-sheet-row">
                      <dt>
                        {entry.label}
                        {entry.scope && (
                          <span className="shortcuts-sheet-scope">{entry.scope}</span>
                        )}
                      </dt>
                      <dd>
                        {entry.chords.length === 0 ? (
                          <span className="shortcuts-sheet-none">{entry.empty}</span>
                        ) : (
                          <span className="shortcuts-sheet-chords">
                            {entry.chords.map((chord, index) => (
                              <span
                                key={`${chord}-${index}`}
                                className="shortcuts-sheet-chord-group"
                              >
                                {index > 0 && (
                                  <span className="shortcuts-sheet-or" aria-hidden="true">
                                    /
                                  </span>
                                )}
                                <KeyChips chord={chord} />
                              </span>
                            ))}
                          </span>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))
          )}
        </div>

        <div className="modal-footer shortcuts-sheet-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {copy.close}
            <kbd className="shortcuts-sheet-key shortcuts-sheet-footer-key" aria-hidden="true">
              Esc
            </kbd>
          </button>
        </div>
      </div>
    </div>
  )
}
