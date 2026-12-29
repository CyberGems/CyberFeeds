import { useState, useCallback, useEffect, useRef } from 'react'

interface ConfirmOptions {
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  variant?: 'danger' | 'warning' | 'info'
}

interface ConfirmState extends ConfirmOptions {
  isOpen: boolean
}

interface UseConfirmResult {
  confirm: (options: ConfirmOptions) => Promise<boolean>
  confirmState: ConfirmState
  handleConfirm: () => void
  handleCancel: () => void
}

export function useConfirm(): UseConfirmResult {
  const [state, setState] = useState<ConfirmState>({
    isOpen: false,
    title: '',
    message: '',
    confirmText: '',
    cancelText: '',
    variant: 'info'
  })
  const resolveRef = useRef<((value: boolean) => void) | null>(null)

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      resolveRef.current = resolve
      setState((prev) => ({
        ...prev,
        isOpen: true,
        ...options
      }))
    })
  }, [])

  // If the owning panel unmounts while the dialog is open, settle the promise
  // as a cancel: callers await it and would otherwise hang forever.
  useEffect(() => {
    return () => {
      resolveRef.current?.(false)
      resolveRef.current = null
    }
  }, [])

  const handleConfirm = useCallback(() => {
    resolveRef.current?.(true)
    resolveRef.current = null
    setState((prev) => ({ ...prev, isOpen: false }))
  }, [])

  const handleCancel = useCallback(() => {
    resolveRef.current?.(false)
    resolveRef.current = null
    setState((prev) => ({ ...prev, isOpen: false }))
  }, [])

  return {
    confirm,
    confirmState: state,
    handleConfirm,
    handleCancel
  }
}
