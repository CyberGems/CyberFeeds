/**
 * Shared notification popup sizing, scaling, and monitor bounds helpers.
 * Pure TypeScript with no Electron or Node imports.
 */

export const DEFAULT_NOTIFICATION_DURATION_MS = 10_000

export const NOTIFICATION_SCALE_MIN = 80
export const NOTIFICATION_SCALE_MAX = 130
export const NOTIFICATION_SCALE_STEP = 5
export const DEFAULT_NOTIFICATION_SCALE = 100

export const NOTIFICATION_WIDTH_MIN = 360
export const NOTIFICATION_WIDTH_MAX = 640
export const NOTIFICATION_WIDTH_STEP = 10
export const DEFAULT_NOTIFICATION_WIDTH = 460

export const NOTIFICATION_SCROLLBAR_W = 16

export const DEFAULT_MAX_HEIGHT_PERCENT = 65
export const MIN_MAX_HEIGHT_PERCENT = 35
export const MAX_MAX_HEIGHT_PERCENT = 90

export function normalizeNotificationScale(value: unknown): number {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return DEFAULT_NOTIFICATION_SCALE
  const bounded = Math.min(NOTIFICATION_SCALE_MAX, Math.max(NOTIFICATION_SCALE_MIN, numeric))
  return Math.round(bounded / NOTIFICATION_SCALE_STEP) * NOTIFICATION_SCALE_STEP
}

export function notificationScaleToZoomFactor(value: unknown): number {
  return normalizeNotificationScale(value) / 100
}

export function normalizeNotificationWidth(value: unknown): number {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return DEFAULT_NOTIFICATION_WIDTH
  const bounded = Math.min(NOTIFICATION_WIDTH_MAX, Math.max(NOTIFICATION_WIDTH_MIN, numeric))
  return Math.round(bounded / NOTIFICATION_WIDTH_STEP) * NOTIFICATION_WIDTH_STEP
}

export function normalizeNotificationMaxHeightPercent(value: unknown): number {
  const numeric = Number(value)
  // Legacy settings defaulted to 120 when maxHeight was not exposed in the UI;
  // treat values outside the valid range as unset instead of exceeding screen height.
  if (
    !Number.isFinite(numeric) ||
    numeric < MIN_MAX_HEIGHT_PERCENT ||
    numeric > MAX_MAX_HEIGHT_PERCENT
  ) {
    return DEFAULT_MAX_HEIGHT_PERCENT
  }
  return Math.round(numeric)
}

export function maxNotifierBounds(
  workArea: { width: number; height: number },
  marginX: number,
  marginY: number,
  maxHeightPercent: number
): { maxWinW: number; maxWinH: number } {
  const mx = Math.max(4, Math.round(Number(marginX) || 16))
  const my = Math.max(4, Math.round(Number(marginY) || 16))
  const maxWinW = Math.max(240, workArea.width - mx * 2)
  const availableH = Math.max(120, workArea.height - my * 2)
  const maxWinH = Math.max(
    120,
    Math.min(
      availableH,
      Math.round((workArea.height * normalizeNotificationMaxHeightPercent(maxHeightPercent)) / 100)
    )
  )
  return { maxWinW, maxWinH }
}

export function computeNotifierWindowSize(params: {
  workArea: { width: number; height: number }
  marginX: number
  marginY: number
  maxHeight: number
  popupScale?: number
  popupWidth?: number
  desiredCssHeight: number
}): { winW: number; winH: number; maxWinW: number; maxWinH: number; zoom: number } {
  const zoom = notificationScaleToZoomFactor(params.popupScale)
  const logicalW = normalizeNotificationWidth(params.popupWidth)
  const { maxWinW, maxWinH } = maxNotifierBounds(
    params.workArea,
    params.marginX,
    params.marginY,
    params.maxHeight
  )
  // +2 safety: at zoom the DIP rounding can leave the CSS viewport a
  // fraction under logicalW + scrollbar, clipping the card's right border.
  const winW = Math.min(
    maxWinW,
    Math.max(240, Math.round((logicalW + NOTIFICATION_SCROLLBAR_W) * zoom) + 2)
  )
  const winH = Math.min(
    maxWinH,
    Math.max(100, Math.ceil(Math.max(1, params.desiredCssHeight) * zoom))
  )
  return { winW, winH, maxWinW, maxWinH, zoom }
}

export interface NotifierActionLabels {
  markRead: string
  mute: string
  view: string
  open: string
}

/**
 * Estimate the minimum CSS card width needed so all four labeled action buttons
 * and the relative timestamp fit on a single unwrapped row in any language.
 */
export function minLabeledActionsWidth(labels: NotifierActionLabels): number {
  const totalChars =
    labels.markRead.length + labels.mute.length + labels.view.length + labels.open.length
  return Math.ceil(241 + totalChars * 6.0)
}

export function shouldUseCompactActionButtons(params: {
  displayMode: 'automatic' | 'detailed' | 'compact'
  effectiveLogicalWidth: number
  labels: NotifierActionLabels
}): boolean {
  if (params.displayMode === 'compact') return true
  return params.effectiveLogicalWidth < minLabeledActionsWidth(params.labels)
}
