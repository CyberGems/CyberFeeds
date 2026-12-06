import { useState, useCallback } from 'react'

interface AlertOptions {
  title: string
  message: string
  confirmText?: string
  variant?: 'success' | 'info' | 'warning' | 'error'
}

interface AlertState extends AlertOptions {
  isOpen: boolean
  resolve?: () => void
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
    confirmText: 'OK',
    variant: 'info'
  })

  const alert = useCallback((options: AlertOptions): Promise<void> => {
    return new Promise((resolve) => {
      setState({
        isOpen: true,
        ...options,
        resolve
      })
    })
  }, [])

  const { resolve } = state

  const handleClose = useCallback(() => {
    resolve?.()
    setState((prev) => ({ ...prev, isOpen: false }))
  }, [resolve])

  return {
    alert,
    alertState: state,
    handleClose
  }
}
