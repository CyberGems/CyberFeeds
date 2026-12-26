import { Keyboard, X } from 'lucide-react'
import Toggle from '../Toggle'
import Tooltip from '../Tooltip'
import { CardTitle, HotkeyRecorder } from './shared'
import { TAB_META } from './meta'
import type { KeyboardShortcuts } from '../../types'
import type { SettingsTabContext } from './types'

export function KeyboardSettingsTab({ ctx }: { ctx: SettingsTabContext }): JSX.Element {
  const { confirm, local, localRef, persist, t, updateShortcuts } = ctx

  return (
    <>
      <div className="settings-card">
        <CardTitle icon={Keyboard} accent={TAB_META.keyboard.accent}>
          {t.settings.keyboard.title}
        </CardTitle>
        {Object.entries(local.shortcuts).map(([key, shortcut]) => (
          <div key={key} className="shortcut-row">
            <span className="settings-row-label">
              {t.settings.keyboard.actions[key as keyof typeof t.settings.keyboard.actions]}
            </span>
            <div className="shortcut-controls">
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
                    className="btn btn-ghost btn-shortcut-clear"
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
                    aria-label={t.settings.keyboard.clear}
                  >
                    <X size={12} />
                  </button>
                </Tooltip>
              ) : null}
            </div>
            {key === 'showHide' ? (
              <span className="shortcut-scope-text shortcut-scope-fixed">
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
                  className={`toggle shortcut-scope-toggle${shortcut.accelerator.trim() ? '' : ' disabled'}`}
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
                  <span className="shortcut-scope-text">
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
          className="btn btn-secondary btn-font-11 shortcut-reset-btn"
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
