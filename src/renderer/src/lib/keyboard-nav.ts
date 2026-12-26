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

const RADIO_NAV_KEYS = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End']

/**
 * Roving tabindex value for `role="radio"` options: the checked option (or the
 * first option when nothing valid is checked) is the single Tab stop of the
 * group; every other option is reachable with the arrow keys.
 */
export function radioTabIndex(isChecked: boolean, isFirstOption: boolean): 0 | -1 {
  return isChecked || isFirstOption ? 0 : -1
}

/**
 * Target index for a radio group key press. Per the WAI-ARIA radio pattern,
 * arrows wrap around the ends of the group while Home/End jump to the extremes.
 */
export function nextRadioIndex(key: string, currentIndex: number, count: number): number | null {
  if (count <= 0 || currentIndex < 0 || currentIndex >= count) return null
  if (key === 'ArrowRight' || key === 'ArrowDown') return (currentIndex + 1) % count
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (currentIndex - 1 + count) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}

/**
 * WAI-ARIA radiogroup keyboard support: arrows (plus Home/End) move focus to
 * the sibling radio and activate it, so the group's own onClick handlers and
 * side effects run exactly as they do on a mouse click.
 */
export function moveRadioGroupFocus(
  event: React.KeyboardEvent<HTMLElement>,
  selector = '[role="radio"]'
): void {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (!RADIO_NAV_KEYS.includes(event.key)) return

  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(selector)).filter(
    (item) => !item.hasAttribute('disabled') && item.getAttribute('aria-disabled') !== 'true'
  )
  const origin = (event.target as HTMLElement).closest(selector) as HTMLElement | null
  const index = items.indexOf(origin as HTMLElement)
  if (index === -1) return

  const next = nextRadioIndex(event.key, index, items.length)
  if (next === null) return
  const target = items[next]
  event.preventDefault()
  target.focus()
  if (target !== origin) target.click()
}

/**
 * Spatial arrow navigation for a fixed-size grid of positions (e.g. the 3x3
 * notification placement monitor) whose cells may include non-selectable
 * spacers. Returns the value id to activate next, skipping spacers in the
 * direction of travel and wrapping inside the grid.
 */
export function nextGridCellKey(
  key: string,
  currentKey: string | undefined,
  cells: ReadonlyArray<string | null>,
  columns: number
): string | null {
  if (!currentKey || columns <= 0) return null
  const currentIndex = cells.indexOf(currentKey)
  if (currentIndex === -1) return null

  if (key === 'Home') return cells.find((cell) => cell !== null) ?? null
  if (key === 'End') return [...cells].reverse().find((cell) => cell !== null) ?? null

  const delta =
    key === 'ArrowDown'
      ? { row: 1, col: 0 }
      : key === 'ArrowUp'
        ? { row: -1, col: 0 }
        : key === 'ArrowRight'
          ? { row: 0, col: 1 }
          : key === 'ArrowLeft'
            ? { row: 0, col: -1 }
            : null
  if (!delta) return null

  const rows = Math.ceil(cells.length / columns)
  let row = Math.floor(currentIndex / columns)
  let col = currentIndex % columns
  for (let step = 0; step < rows * columns; step++) {
    row = (row + delta.row + rows) % rows
    col = (col + delta.col + columns) % columns
    const candidate = cells[row * columns + col]
    if (candidate) return candidate
  }
  return null
}

export function moveGridRadioFocus(
  event: React.KeyboardEvent<HTMLElement>,
  cells: ReadonlyArray<string | null>,
  columns: number
): void {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const origin = (event.target as HTMLElement).closest<HTMLElement>('[data-grid-key]')
  if (!origin || !event.currentTarget.contains(origin)) return
  const nextKey = nextGridCellKey(event.key, origin.dataset.gridKey, cells, columns)
  if (!nextKey) return
  const target = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>('[data-grid-key]')
  ).find((item) => item.dataset.gridKey === nextKey)
  if (!target) return
  event.preventDefault()
  target.focus()
  if (target !== origin) target.click()
}
