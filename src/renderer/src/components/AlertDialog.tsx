import { useEffect, useId, useRef } from 'react'
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react'
import { useOverlayDismiss } from '../hooks/useOverlayDismiss'
import Tooltip from './Tooltip'
import { useTranslation } from '../hooks/useTranslation'

interface AlertDialogProps {
  isOpen: boolean
  title: string
  message: string
  confirmText?: string
  variant?: 'success' | 'info' | 'warning' | 'error'
  onClose: () => void
}

export default function AlertDialog({
  isOpen,
  title,
  message,
  confirmText,
  variant = 'info',
  onClose
}: AlertDialogProps): JSX.Element | null {
  const { t } = useTranslation()
  const confirmLabel = confirmText || t.common.ok
  const overlayDismiss = useOverlayDismiss(onClose)
  const previouslyFocused = useRef<HTMLElement | null>(null)
  const confirmButtonRef = useRef<HTMLButtonElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const titleId = useId()

  // Capture the opener, then move focus in: React's autoFocus would run before
  // this and the opener would be lost. On close, focus goes back to it.
  useEffect(() => {
    if (!isOpen) return
    previouslyFocused.current = document.activeElement as HTMLElement | null
    confirmButtonRef.current?.focus()
    return () => {
      const target = previouslyFocused.current
      previouslyFocused.current = null
      if (target && document.contains(target)) target.focus()
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return

    const handleEscape = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }

    const handleEnter = (e: KeyboardEvent): void => {
      if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return
      // A focused control already handles Enter natively; acting here too
      // would run the action twice.
      const target = e.target
      if (target instanceof Element && target.closest('button, a[href], input, select, textarea'))
        return
      onClose()
    }

    // Keep Tab cycling inside the dialog instead of leaking to the page
    // behind the overlay.
    const handleTab = (e: KeyboardEvent): void => {
      if (e.key !== 'Tab') return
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
    }

    document.addEventListener('keydown', handleEscape)
    document.addEventListener('keydown', handleEnter)
    document.addEventListener('keydown', handleTab)
    return () => {
      document.removeEventListener('keydown', handleEscape)
      document.removeEventListener('keydown', handleEnter)
      document.removeEventListener('keydown', handleTab)
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  const getIcon = (): JSX.Element => {
    switch (variant) {
      case 'success':
        return <CheckCircle2 size={24} style={{ color: 'var(--green)' }} />
      case 'error':
        return <XCircle size={24} style={{ color: 'var(--red)' }} />
      case 'warning':
        return <AlertTriangle size={24} style={{ color: 'var(--orange)' }} />
      default:
        return <Info size={24} style={{ color: 'var(--accent)' }} />
    }
  }

  const getConfirmButtonClass = (): string => {
    switch (variant) {
      case 'success':
        return 'alert-dialog-btn alert-dialog-btn-success'
      case 'error':
        return 'alert-dialog-btn alert-dialog-btn-danger'
      case 'warning':
        return 'alert-dialog-btn alert-dialog-btn-warning'
      default:
        return 'alert-dialog-btn alert-dialog-btn-primary'
    }
  }

  return (
    <div className="confirm-dialog-overlay" data-dialog-open="true" {...overlayDismiss}>
      <div
        ref={containerRef}
        className="confirm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="confirm-dialog-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {getIcon()}
            <h2 id={titleId} className="confirm-dialog-title">
              {title}
            </h2>
          </div>
          <Tooltip label={t.common.close} placement="left">
            <button className="confirm-dialog-close" onClick={onClose} aria-label={t.common.close}>
              <X size={18} />
            </button>
          </Tooltip>
        </div>
        <div className="confirm-dialog-body">
          <p className="confirm-dialog-message">{message}</p>
        </div>
        <div className="confirm-dialog-footer">
          <button className={getConfirmButtonClass()} ref={confirmButtonRef} onClick={onClose}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
