import { useState, useCallback } from 'react'

interface ConfirmOptions {
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  variant?: 'danger' | 'warning' | 'info'
}

interface ConfirmState extends ConfirmOptions {
  isOpen: boolean
  resolve?: (value: boolean) => void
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
    confirmText: 'Confirm',
    cancelText: 'Cancel',
    variant: 'info'
  })

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setState({
        isOpen: true,
        ...options,
        resolve
      })
    })
  }, [])

  const { resolve } = state

  const handleConfirm = useCallback(() => {
    resolve?.(true)
    setState((prev) => ({ ...prev, isOpen: false }))
  }, [resolve])

  const handleCancel = useCallback(() => {
    resolve?.(false)
    setState((prev) => ({ ...prev, isOpen: false }))
  }, [resolve])

  return {
    confirm,
    confirmState: state,
    handleConfirm,
    handleCancel
  }
}
