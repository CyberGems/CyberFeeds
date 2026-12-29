import { useState, useEffect, useCallback, useRef } from 'react'
import { Download, Power, X } from 'lucide-react'
import { useTranslation } from '../hooks/useTranslation'
import { useSettingsStore } from '../store/settings.store'
import { useOverlayDismiss } from '../hooks/useOverlayDismiss'
import Tooltip from './Tooltip'

interface CloseDialogProps {
  isOpen: boolean
  onClose: () => void
}

export default function CloseDialog({ isOpen, onClose }: CloseDialogProps): JSX.Element | null {
  const { t } = useTranslation()
  const { update } = useSettingsStore()
  const [remember, setRemember] = useState(false)
  const overlayDismiss = useOverlayDismiss(onClose)
  const containerRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const previouslyFocused = useRef<HTMLElement | null>(null)

  // Move focus into the dialog on open (onto the safe cancel action) and
  // restore it on close, matching the other dialogs.
  useEffect(() => {
    if (!isOpen) return
    previouslyFocused.current = document.activeElement as HTMLElement | null
    closeButtonRef.current?.focus()
    return () => {
      const target = previouslyFocused.current
      previouslyFocused.current = null
      if (target && document.contains(target)) target.focus()
    }
  }, [isOpen])

  // Reset the checkbox each time the dialog opens. Adjusting state during render
  // is React's documented alternative to an effect here: the reset lands in the
  // same commit as the open, so the user never sees the previous answer.
  const [wasOpen, setWasOpen] = useState(isOpen)
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen)
    if (isOpen) setRemember(false)
  }

  const chooseAction = useCallback(
    (action: 'tray' | 'quit') => {
      onClose()
      if (remember) {
        update({
          closeChoiceRemembered: true,
          minimizeToTray: action === 'tray'
        })
      }
      void window.api.respondCloseChoice(action, remember)
    },
    [onClose, remember, update]
  )

  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }

      if (e.key === 'Tab') {
        const container = containerRef.current
        if (!container) return
        const items = Array.from(
          container.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea')
        ).filter((el) => !el.hasAttribute('disabled') && el.offsetParent !== null)
        if (items.length === 0) return
        const first = items[0]
        const last = items[items.length - 1]
        const active = document.activeElement
        if (e.shiftKey && (active === first || !container.contains(active))) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && active === last) {
          e.preventDefault()
          first.focus()
        }
        return
      }

      const activeTag = (document.activeElement as HTMLElement | null)?.tagName

      if (e.key === 'Enter') {
        // Native controls (buttons, checkbox, select) handle Enter themselves.
        if (
          activeTag === 'BUTTON' ||
          activeTag === 'INPUT' ||
          activeTag === 'SELECT' ||
          activeTag === 'TEXTAREA'
        )
          return
        e.preventDefault()
        chooseAction('tray')
        return
      }

      if (e.key === ' ' || e.code === 'Space') {
        if (
          activeTag === 'INPUT' ||
          activeTag === 'BUTTON' ||
          activeTag === 'SELECT' ||
          activeTag === 'TEXTAREA'
        )
          return
        e.preventDefault()
        chooseAction('quit')
        return
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, chooseAction, onClose])

  if (!isOpen) return null

  return (
    <div className="close-dialog-overlay" data-dialog-open="true" {...overlayDismiss}>
      <div
        ref={containerRef}
        className="close-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="close-dialog-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="close-dialog-header">
          <h2 id="close-dialog-title" className="close-dialog-title">
            {t.closeDialog.title}
          </h2>
          <Tooltip label={t.closeDialog.cancel} placement="bottom">
            <button
              type="button"
              className="close-dialog-close"
              ref={closeButtonRef}
              onClick={onClose}
              aria-label={t.closeDialog.cancel}
            >
              <X size={15} />
            </button>
          </Tooltip>
        </div>

        <div className="close-dialog-body">
          <p className="close-dialog-desc">{t.closeDialog.description}</p>

          <button
            type="button"
            className="close-dialog-option"
            onClick={() => chooseAction('tray')}
          >
            <span className="close-dialog-icon close-dialog-icon-tray">
              <Download size={17} />
            </span>
            <span className="close-dialog-option-texts">
              <span className="close-dialog-option-title">{t.closeDialog.minimizeToTray}</span>
              <span className="close-dialog-option-desc">{t.closeDialog.minimizeToTrayDesc}</span>
            </span>
            <kbd className="modal-key">
              <svg className="modal-key-glyph" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path
                  d="M2 10.5 L7 5.2 L4.8 9 L14.6 9 L14.6 2.5 L17.4 2.5 L17.4 9 A2.8 2.8 0 0 1 14.6 11.8 L4.8 11.8 L7 15.8 Z"
                  fill="currentColor"
                  stroke="none"
                />
              </svg>
            </kbd>
          </button>

          <button
            type="button"
            className="close-dialog-option"
            onClick={() => chooseAction('quit')}
          >
            <span className="close-dialog-icon close-dialog-icon-quit">
              <Power size={17} />
            </span>
            <span className="close-dialog-option-texts">
              <span className="close-dialog-option-title">{t.closeDialog.quit}</span>
              <span className="close-dialog-option-desc">{t.closeDialog.quitDesc}</span>
            </span>
            <kbd className="modal-key">{t.closeDialog.space}</kbd>
          </button>

          <label className="close-dialog-checkbox-label">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="close-dialog-checkbox"
            />
            <span className="close-dialog-checkbox-text">{t.closeDialog.rememberChoice}</span>
          </label>
        </div>
      </div>
    </div>
  )
}
