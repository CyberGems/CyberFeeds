/**
 * Shared geometry helper for revealing partially clipped tabs in the article tab bar.
 * Pure TypeScript with no Electron or DOM imports.
 */

export interface HorizontalRect {
  left: number
  right: number
}

export const TAB_REVEAL_PADDING_PX = 4
export const TAB_CLIP_TOLERANCE_PX = 1
export const TAB_HOVER_REVEAL_MS = 140

/**
 * Compute the minimal horizontal scroll delta (`scrollBy({ left: delta })`)
 * needed to bring a partially clipped tab fully inside the visible strip.
 * Returns `0` when the tab already fits or overflows both edges at once.
 */
export function computeClippedTabScrollDelta(
  tab: HorizontalRect,
  strip: HorizontalRect,
  padding = TAB_REVEAL_PADDING_PX
): number {
  const tabWidth = tab.right - tab.left
  const stripWidth = strip.right - strip.left
  if (tabWidth <= 0 || stripWidth <= 0) return 0

  const clippedRight = tab.right > strip.right + TAB_CLIP_TOLERANCE_PX
  const clippedLeft = tab.left < strip.left - TAB_CLIP_TOLERANCE_PX
  if (clippedLeft === clippedRight) return 0

  const effectivePadding = Math.max(0, Math.min(padding, Math.floor((stripWidth - tabWidth) / 2)))
  if (clippedRight) {
    return Math.ceil(tab.right - strip.right + effectivePadding)
  }
  return Math.floor(tab.left - strip.left - effectivePadding)
}
