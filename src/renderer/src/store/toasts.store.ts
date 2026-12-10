import { create } from 'zustand'

export type ToastVariant = 'error' | 'success' | 'info'

export interface Toast {
  id: number
  title: string
  detail?: string
  variant: ToastVariant
}

interface ToastsState {
  toasts: Toast[]
  show: (toast: Omit<Toast, 'id'>) => number
  dismiss: (id: number) => void
}

let nextToastId = 1

/**
 * Transient messages rendered by ToastHost. Living in a store lets code
 * outside React (article actions, IPC failures) report a problem instead of
 * only logging it.
 */
export const useToastsStore = create<ToastsState>((set) => ({
  toasts: [],
  show: (toast) => {
    const id = nextToastId++
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }))
    return id
  },
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }))
}))
