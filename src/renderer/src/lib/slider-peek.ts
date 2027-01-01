import type { InputHTMLAttributes } from 'react'

const RANGE_PEEK_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'PageUp',
  'PageDown',
  'Home',
  'End'
])

/** How long a click or keyboard change leaves the backdrop clear. */
export const PEEK_IDLE_MS = 1200
/** Brief linger after pointer release so the final frame stays visible. */
export const PEEK_RELEASE_MS = 120

export interface StartPeekOptions {
  holdPointer?: boolean
}

export interface AppearancePeekController {
  start: (target: HTMLElement, options?: StartPeekOptions) => void
  stop: (target?: HTMLElement) => void
  dispose: () => void
}

/**
 * Hides the settings overlay backdrop while an appearance control is being
 * previewed. A pointer hold keeps the backdrop hidden from pointerdown until
 * pointerup or pointercancel, with no idle timeout while the pointer is down.
 * Clicks and keyboard steps reveal it for a short idle window instead.
 */
export function createAppearancePeek(): AppearancePeekController {
  let idleTimer: ReturnType<typeof setTimeout> | null = null
  let activeOverlay: HTMLElement | null = null
  let detachPointerHold: (() => void) | null = null
  let holding = false

  const clearIdleTimer = (): void => {
    if (idleTimer) {
      clearTimeout(idleTimer)
      idleTimer = null
    }
  }

  const detach = (): void => {
    if (detachPointerHold) {
      detachPointerHold()
      detachPointerHold = null
    }
  }

  const removeFrom = (overlay: HTMLElement | null): void => {
    if (!overlay) return
    overlay.classList.remove('is-peeking')
    if (activeOverlay === overlay) activeOverlay = null
  }

  const finishPeek = (overlay: HTMLElement, delayMs: number): void => {
    clearIdleTimer()
    detach()
    holding = false
    if (delayMs <= 0) {
      removeFrom(overlay)
      return
    }
    idleTimer = setTimeout(() => {
      idleTimer = null
      removeFrom(overlay)
    }, delayMs)
  }

  const start: AppearancePeekController['start'] = (target, options = {}) => {
    const overlay = target.closest('.panel-overlay') as HTMLElement | null
    if (!overlay) return
    if (holding) return

    clearIdleTimer()
    detach()
    if (activeOverlay && activeOverlay !== overlay) removeFrom(activeOverlay)
    activeOverlay = overlay
    overlay.classList.add('is-peeking')

    if (options.holdPointer) {
      holding = true
      const release = (): void => finishPeek(overlay, PEEK_RELEASE_MS)
      const cancel = (): void => finishPeek(overlay, 0)
      window.addEventListener('pointerup', release)
      window.addEventListener('pointercancel', cancel)
      window.addEventListener('blur', cancel)
      detachPointerHold = () => {
        window.removeEventListener('pointerup', release)
        window.removeEventListener('pointercancel', cancel)
        window.removeEventListener('blur', cancel)
      }
      return
    }

    idleTimer = setTimeout(() => {
      idleTimer = null
      removeFrom(overlay)
    }, PEEK_IDLE_MS)
  }

  const stop: AppearancePeekController['stop'] = (target) => {
    clearIdleTimer()
    detach()
    holding = false
    if (target) {
      removeFrom(target.closest('.panel-overlay') as HTMLElement | null)
      return
    }
    document
      .querySelectorAll<HTMLElement>('.panel-overlay.is-peeking')
      .forEach((overlay) => overlay.classList.remove('is-peeking'))
    activeOverlay = null
  }

  const dispose = (): void => {
    stop()
  }

  return { start, stop, dispose }
}

/**
 * Shared peek handlers for settings range sliders: dragging keeps the
 * backdrop hidden until pointer release, and keyboard steps reveal it for the
 * short idle window. Pointer capture keeps the release event targeted even
 * when the pointer leaves the slider or the window.
 */
export function sliderPeekHandlers(
  peek: AppearancePeekController
): Pick<InputHTMLAttributes<HTMLInputElement>, 'onPointerDown' | 'onKeyDown' | 'onBlur'> {
  return {
    onPointerDown: (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // Synthetic events and older embedded engines may not support capture.
      }
      peek.start(e.currentTarget, { holdPointer: true })
    },
    onKeyDown: (e) => {
      if (RANGE_PEEK_KEYS.has(e.key)) peek.start(e.currentTarget)
    },
    onBlur: (e) => peek.stop(e.currentTarget)
  }
}
