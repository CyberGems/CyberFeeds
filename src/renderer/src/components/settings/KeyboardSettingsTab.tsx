import { X } from 'lucide-react'
import Toggle from '../Toggle'
import Tooltip from '../Tooltip'
import { HotkeyRecorder } from './shared'
import type { KeyboardShortcuts } from '../../types'
import type { SettingsTabContext } from './types'

export function KeyboardSettingsTab({ ctx }: { ctx: SettingsTabContext }): JSX.Element {
  const { confirm, local, localRef, persist, t, updateShortcuts } = ctx

  return (
    <>
      <div className="settings-card">
        {Object.entries(local.shortcuts).map(([key, shortcut]) => (
          <div key={key} className="shortcut-row">
            <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>
              {t.settings.keyboard.actions[key as keyof typeof t.settings.keyboard.actions]}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <HotkeyRecorder
                actionKey={key}
                label={t.settings.keyboard.actions[key as keyof typeof t.settings.keyboard.actions]}
                value={shortcut.accelerator}
                onChange={(newVal) => {
                  const cur = localRef.current.shortcuts
                  const newShortcuts = { ...cur }
                  newShortcuts[key as keyof KeyboardShortcuts] = {
                    ...cur[key as keyof KeyboardShortcuts],
                    accelerator: newVal,
                    enabled: newVal !== ''
                  }
                  updateShortcuts(newShortcuts)
                }}
                shortcuts={local.shortcuts}
                t={t}
              />
              {shortcut.accelerator ? (
                <Tooltip label={t.settings.keyboard.clear} placement="bottom">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{
                      fontSize: 12,
                      width: 26,
                      height: 26,
                      padding: 0,
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border)',
                      background: 'var(--bg-2)',
                      cursor: 'pointer',
                      color: 'var(--orange)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                    onClick={() => {
                      const cur = localRef.current.shortcuts
                      const newShortcuts = { ...cur }
                      newShortcuts[key as keyof KeyboardShortcuts] = {
                        ...cur[key as keyof KeyboardShortcuts],
                        accelerator: '',
                        enabled: false
                      }
                      updateShortcuts(newShortcuts)
                    }}
                  >
                    <X size={12} />
                  </button>
                </Tooltip>
              ) : null}
            </div>
            {key === 'showHide' ? (
              <span
                style={{
                  fontSize: 11,
                  color: 'var(--text-secondary)',
                  display: 'inline-block',
                  width: 42,
                  textAlign: 'left'
                }}
              >
                {t.settings.keyboard.scopeGlobal}
              </span>
            ) : (
              <Tooltip
                label={
                  !shortcut.accelerator.trim()
                    ? t.settings.keyboard.scopeRequiresShortcut
                    : shortcut.global
                      ? t.settings.keyboard.scopeGlobalHint
                      : t.settings.keyboard.scopeAppHint
                }
                placement="bottom"
              >
                <div
                  className={`toggle${shortcut.accelerator.trim() ? '' : ' disabled'}`}
                  style={{ margin: 0 }}
                >
                  <Toggle
                    checked={shortcut.global}
                    disabled={!shortcut.accelerator.trim()}
                    label={
                      shortcut.global
                        ? t.settings.keyboard.scopeGlobal
                        : t.settings.keyboard.scopeApp
                    }
                    onChange={(next) => {
                      const cur = localRef.current.shortcuts
                      const newShortcuts = { ...cur }
                      newShortcuts[key as keyof KeyboardShortcuts] = {
                        ...cur[key as keyof KeyboardShortcuts],
                        global: next
                      }
                      updateShortcuts(newShortcuts)
                    }}
                  />
                  <span
                    style={{
                      fontSize: 11,
                      color: 'var(--text-secondary)',
                      display: 'inline-block',
                      minWidth: 42,
                      textAlign: 'left'
                    }}
                  >
                    {shortcut.global
                      ? t.settings.keyboard.scopeGlobal
                      : t.settings.keyboard.scopeApp}
                  </span>
                </div>
              </Tooltip>
            )}
          </div>
        ))}

        <button
          type="button"
          className="btn btn-secondary"
          style={{ fontSize: 11, marginTop: 12 }}
          onClick={async () => {
            const confirmed = await confirm({
              title: t.settings.keyboard.resetToDefaults,
              message: t.settings.keyboard.resetConfirmMsg,
              confirmText: t.settings.keyboard.resetToDefaults,
              cancelText: t.sidebar.cancel,
              variant: 'warning'
            })
            if (!confirmed) return
            const result = (await window.api.resetShortcuts()) as {
              ok?: boolean
              shortcuts?: KeyboardShortcuts
            }
            if (result?.shortcuts) {
              persist({ ...localRef.current, shortcuts: result.shortcuts })
            }
          }}
        >
          {t.settings.keyboard.resetToDefaults}
        </button>
      </div>
    </>
  )
}
