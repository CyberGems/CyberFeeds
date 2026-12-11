import { useState, useEffect, useCallback } from 'react'

/**
 * High-performance row resize hook for layouts stacked vertically.
 * - During drag: updates CSS variable directly on <html> — zero React re-renders
 * - On drag end: persists to localStorage and commits state
 */
export function useRowResize(
  key: string,
  defaultHeight: number,
  min: number,
  max: number
): {
  height: number
  min: number
  max: number
  startDrag: (e: React.MouseEvent) => void
  onKeyDown: (e: React.KeyboardEvent) => void
} {
  const storageKey = `cyberfeeds-row-${key}`
  const cssVar = `--row-${key}`

  const [height, setHeight] = useState<number>(() => {
    try {
      const stored = localStorage.getItem(storageKey)
      if (stored) return Math.min(max, Math.max(min, Number(stored)))
    } catch {
      /* ignore */
    }
    return defaultHeight
  })

  useEffect(() => {
    document.documentElement.style.setProperty(cssVar, `${height}px`)
  }, [height, cssVar])

  const startDrag = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault()
      const startY = e.clientY
      const startH = height

      document.body.style.cursor = 'row-resize'
      document.body.style.userSelect = 'none'

      const onMove = (me: MouseEvent): void => {
        const newH = Math.min(max, Math.max(min, startH + me.clientY - startY))
        document.documentElement.style.setProperty(cssVar, `${newH}px`)
      }

      const onUp = (me: MouseEvent): void => {
        const newH = Math.min(max, Math.max(min, startH + me.clientY - startY))
        document.body.style.cursor = ''
        document.body.style.userSelect = ''
        window.removeEventListener('mousemove', onMove)
        window.removeEventListener('mouseup', onUp)
        setHeight(newH)
        try {
          localStorage.setItem(storageKey, String(newH))
        } catch {
          /* ignore */
        }
      }

      window.addEventListener('mousemove', onMove)
      window.addEventListener('mouseup', onUp)
    },
    [height, cssVar, min, max, storageKey]
  )

  const commit = useCallback(
    (next: number): void => {
      const clamped = Math.min(max, Math.max(min, next))
      setHeight(clamped)
      try {
        localStorage.setItem(storageKey, String(clamped))
      } catch {
        /* ignore */
      }
    },
    [max, min, storageKey]
  )

  // Same keyboard contract as the column resize: arrows step, Shift takes a
  // larger step, Home/End jump. Down grows the list, matching the drag.
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent): void => {
      const step = e.shiftKey ? 32 : 8
      let next: number | null = null
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = height + step
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = height - step
      else if (e.key === 'Home') next = min
      else if (e.key === 'End') next = max
      if (next === null) return
      e.preventDefault()
      commit(next)
    },
    [height, min, max, commit]
  )

  return { height, min, max, startDrag, onKeyDown }
}
