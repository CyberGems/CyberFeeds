import { useState, useCallback, useEffect, useRef } from 'react'

interface AlertOptions {
  title: string
  message: string
  confirmText?: string
  variant?: 'success' | 'info' | 'warning' | 'error'
}

interface AlertState extends AlertOptions {
  isOpen: boolean
}

interface UseAlertResult {
  alert: (options: AlertOptions) => Promise<void>
  alertState: AlertState
  handleClose: () => void
}

export function useAlert(): UseAlertResult {
  const [state, setState] = useState<AlertState>({
    isOpen: false,
    title: '',
    message: '',
    confirmText: '',
    variant: 'info'
  })
  const resolveRef = useRef<(() => void) | null>(null)

  const alert = useCallback((options: AlertOptions): Promise<void> => {
    return new Promise((resolve) => {
      resolveRef.current = resolve
      setState((prev) => ({
        ...prev,
        isOpen: true,
        ...options
      }))
    })
  }, [])

  // If the owning panel unmounts while the alert is open, settle the promise:
  // callers await it before continuing and would otherwise hang forever.
  useEffect(() => {
    return () => {
      resolveRef.current?.()
      resolveRef.current = null
    }
  }, [])

  const handleClose = useCallback(() => {
    resolveRef.current?.()
    resolveRef.current = null
    setState((prev) => ({ ...prev, isOpen: false }))
  }, [])

  return {
    alert,
    alertState: state,
    handleClose
  }
}
