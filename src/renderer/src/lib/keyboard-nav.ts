import type React from 'react'

/**
 * Runs `action` when Enter or Space is pressed on the element itself.
 *
 * Elements with `role="button"` do not get native activation, so every
 * converted div calls this from its own key handler.
 */
export function onActivate(event: React.KeyboardEvent, action: () => void): void {
  if (event.target !== event.currentTarget) return
  if (event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  action()
}

/**
 * Moves focus between the items of a list with the arrow keys, Home and End.
 *
 * Items are found by `selector` in DOM order inside the container that owns the
 * handler. The event is only handled when it comes from one of those items, so
 * inputs or nested buttons keep their own key behavior.
 */
export function moveListFocus(
  event: React.KeyboardEvent<HTMLElement>,
  selector: string,
  orientation: 'vertical' | 'horizontal' = 'vertical'
): void {
  // Modified arrows belong to other handlers (e.g. moving a tab).
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const previousKey = orientation === 'horizontal' ? 'ArrowLeft' : 'ArrowUp'
  const nextKey = orientation === 'horizontal' ? 'ArrowRight' : 'ArrowDown'
  if (![previousKey, nextKey, 'Home', 'End'].includes(event.key)) return

  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(selector))
  const index = items.indexOf(event.target as HTMLElement)
  if (index === -1) return

  event.preventDefault()
  let next = index
  if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = items.length - 1
  else if (event.key === nextKey) next = Math.min(items.length - 1, index + 1)
  else next = Math.max(0, index - 1)
  items[next]?.focus()
}
