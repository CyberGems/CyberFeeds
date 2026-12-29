import { useEffect, useRef, useState } from 'react'

const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]'

/**
 * Focus management for a modal that mounts while it is open.
 *
 * Moves focus inside when it opens (to `initialFocus` or the first control),
 * keeps Tab and Shift+Tab cycling inside it, and gives focus back to whatever
 * was focused before it closed. The returned ref must go on the modal root.
 */
export function useModalFocus<T extends HTMLElement>(
  initialFocus?: React.RefObject<HTMLElement | null>
): React.RefObject<T | null> {
  const containerRef = useRef<T>(null)

  // Capture the opener during the first render, before React applies any
  // autoFocus inside the modal during commit. Capturing in the passive
  // effect below would record the autofocused field instead, and restore
  // would then skip focus entirely, leaving it on <body> (CFE-KB-003).
  const [previous] = useState<HTMLElement | null>(() =>
    document.activeElement instanceof HTMLElement ? document.activeElement : null
  )

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const focusables = (): HTMLElement[] =>
      Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (element) =>
          !element.hasAttribute('disabled') &&
          element.getAttribute('tabindex') !== '-1' &&
          (element.offsetParent !== null || element === document.activeElement)
      )

    const target = initialFocus?.current ?? focusables()[0]
    target?.focus()

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Tab') return
      const items = focusables()
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (event.shiftKey && (active === first || !container.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !container.contains(active))) {
        event.preventDefault()
        first.focus()
      }
    }

    container.addEventListener('keydown', onKeyDown)
    return () => {
      container.removeEventListener('keydown', onKeyDown)
      if (previous && !container.contains(previous) && document.contains(previous)) {
        previous.focus()
      }
    }
    // The modal mounts while open, so the initial focus is only read once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return containerRef
}
