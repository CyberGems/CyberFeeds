import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { useToastsStore, type Toast } from '../store/toasts.store'
import { useTranslation } from '../hooks/useTranslation'

const AUTO_DISMISS_MS = 6000

const ICONS = {
  error: AlertTriangle,
  success: CheckCircle2,
  info: Info
} as const

function ToastCard({ toast }: { toast: Toast }): React.JSX.Element {
  const dismiss = useToastsStore((state) => state.dismiss)
  const { t } = useTranslation()
  const Icon = ICONS[toast.variant]
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused) return
    const timer = setTimeout(() => dismiss(toast.id), AUTO_DISMISS_MS)
    return () => clearTimeout(timer)
  }, [dismiss, paused, toast.id])

  return (
    <div
      className={`toast toast-${toast.variant}`}
      role={toast.variant === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false)
      }}
    >
      <Icon size={16} className="toast-icon" aria-hidden="true" />
      <div className="toast-text">
        <div className="toast-title">{toast.title}</div>
        {toast.detail && <div className="toast-detail">{toast.detail}</div>}
      </div>
      <button
        type="button"
        className="toast-close"
        onClick={() => dismiss(toast.id)}
        aria-label={t.common.close}
      >
        <X size={13} />
      </button>
    </div>
  )
}

/** Renders the transient messages queued in the toasts store. */
export default function ToastHost(): React.JSX.Element | null {
  const toasts = useToastsStore((state) => state.toasts)
  if (toasts.length === 0) return null
  return (
    <div className="toast-host">
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} />
      ))}
    </div>
  )
}
