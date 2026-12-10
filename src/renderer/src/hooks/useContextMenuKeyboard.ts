import { useEffect, useRef } from 'react'

interface ContextMenuKeyboardOptions {
  isOpen: boolean
  containerRef: React.RefObject<HTMLElement | null>
  onClose: () => void
}

/**
 * Focuses the element a context menu was opened from, so focus goes back there
 * when the menu closes. Right click does not focus anything on its own.
 */
export function focusMenuTrigger(event: React.MouseEvent<Element>): void {
  const target = event.currentTarget
  if (target instanceof HTMLElement) target.focus()
}

/**
 * Keyboard and screen-reader behavior for a context menu.
 *
 * The menus are plain divs with click handlers, so the roles and focus are
 * applied once the menu is open: every `.ctx-item` becomes a menuitem, the
 * first one gets focus, and arrows, Home, End, Enter/Space and Escape work.
 * Doing it in one place keeps every menu, and every item added later,
 * consistent without repeating attributes on 40 items.
 */
export function useContextMenuKeyboard({
  isOpen,
  containerRef,
  onClose
}: ContextMenuKeyboardOptions): void {
  // Menus pass an inline close callback; keeping it in a ref avoids
  // re-running the effect (and re-focusing the first item) on every render.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!isOpen) return
    const container = containerRef.current
    if (!container) return

    // Whatever had focus when the menu opened gets it back when it closes.
    const previouslyFocused = document.activeElement as HTMLElement | null

    const items = (): HTMLElement[] =>
      Array.from(container.querySelectorAll<HTMLElement>('.ctx-item')).filter(
        (item) => item.getAttribute('aria-disabled') !== 'true'
      )

    for (const item of items()) {
      if (!item.hasAttribute('role')) item.setAttribute('role', 'menuitem')
      item.setAttribute('tabindex', '-1')
    }
    for (const divider of container.querySelectorAll('.ctx-divider')) {
      if (!divider.hasAttribute('role')) divider.setAttribute('role', 'separator')
    }
    items()[0]?.focus()

    const onKeyDown = (event: KeyboardEvent): void => {
      const list = items()
      if (list.length === 0) return
      const index = list.indexOf(document.activeElement as HTMLElement)

      switch (event.key) {
        case 'ArrowDown':
          event.preventDefault()
          list[(index + 1) % list.length].focus()
          break
        case 'ArrowUp':
          event.preventDefault()
          list[(index - 1 + list.length) % list.length].focus()
          break
        case 'Home':
          event.preventDefault()
          list[0].focus()
          break
        case 'End':
          event.preventDefault()
          list[list.length - 1].focus()
          break
        case 'Enter':
        case ' ':
          if (index === -1) return
          event.preventDefault()
          list[index].click()
          break
        case 'Escape':
          event.preventDefault()
          onCloseRef.current()
          break
      }
    }

    container.addEventListener('keydown', onKeyDown)
    return () => {
      container.removeEventListener('keydown', onKeyDown)
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus()
    }
  }, [isOpen, containerRef])
}
