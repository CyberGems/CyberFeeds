import type { InputHTMLAttributes, RefObject } from 'react'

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

/**
 * Shared peek handlers for settings range sliders: pressing or nudging the
 * slider fades the settings panel so the underlying UI preview is visible, and
 * leaving the slider restores it. Pointer events already cover mouse and touch
 * in Chromium, so mouse/touch duplicates are not needed.
 */
export function sliderPeekHandlers(
  peekTimer: RefObject<ReturnType<typeof setTimeout> | null>,
  startPeeking: (target: HTMLElement) => void
): Pick<InputHTMLAttributes<HTMLInputElement>, 'onPointerDown' | 'onKeyDown' | 'onBlur'> {
  return {
    onPointerDown: (e) => startPeeking(e.currentTarget),
    onKeyDown: (e) => {
      if (RANGE_PEEK_KEYS.has(e.key)) startPeeking(e.currentTarget)
    },
    onBlur: (e) => {
      const overlay = e.currentTarget.closest('.panel-overlay')
      if (overlay) {
        if (peekTimer.current) clearTimeout(peekTimer.current)
        overlay.classList.remove('is-peeking')
      }
    }
  }
}
