import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import {
  DEFAULT_NOTIFICATION_DURATION_MS,
  DEFAULT_NOTIFICATION_SCALE,
  DEFAULT_NOTIFICATION_WIDTH,
  computeNotifierWindowSize,
  maxNotifierBounds,
  minLabeledActionsWidth,
  normalizeNotificationMaxHeightPercent,
  normalizeNotificationScale,
  normalizeNotificationWidth,
  notificationScaleToZoomFactor,
  shouldUseCompactActionButtons
} from '../src/shared/notification-size.ts'

test('default notification duration is 10 seconds', () => {
  assert.equal(DEFAULT_NOTIFICATION_DURATION_MS, 10_000)
})

test('scale, width, and maxHeight normalizers clamp, step, and fall back safely', () => {
  assert.equal(normalizeNotificationScale(undefined), DEFAULT_NOTIFICATION_SCALE)
  assert.equal(normalizeNotificationScale(40), 80)
  assert.equal(normalizeNotificationScale(200), 130)
  assert.equal(normalizeNotificationScale(113), 115)
  assert.equal(notificationScaleToZoomFactor(120), 1.2)

  assert.equal(normalizeNotificationWidth(undefined), DEFAULT_NOTIFICATION_WIDTH)
  assert.equal(normalizeNotificationWidth(200), 360)
  assert.equal(normalizeNotificationWidth(900), 640)
  assert.equal(normalizeNotificationWidth(494), 490)

  assert.equal(normalizeNotificationMaxHeightPercent(120), 65)
  assert.equal(normalizeNotificationMaxHeightPercent(10), 65)
  assert.equal(normalizeNotificationMaxHeightPercent(70.4), 70)
})

test('computeNotifierWindowSize scales proportionally and clamps strictly inside monitor workArea', () => {
  const desktop = computeNotifierWindowSize({
    workArea: { width: 1920, height: 1040 },
    marginX: 16,
    marginY: 16,
    maxHeight: 65,
    popupScale: 120,
    popupWidth: 500,
    desiredCssHeight: 300
  })
  assert.equal(desktop.zoom, 1.2)
  assert.equal(desktop.winW, Math.round((500 + 16) * 1.2) + 2)
  assert.equal(desktop.winH, 360)
  assert.ok(desktop.winW <= desktop.maxWinW)
  assert.ok(desktop.winH <= desktop.maxWinH)

  // Small display with tall stack and max scale: bounds stay inside workArea minus margins
  const smallDisplay = computeNotifierWindowSize({
    workArea: { width: 800, height: 600 },
    marginX: 16,
    marginY: 16,
    maxHeight: 90,
    popupScale: 130,
    popupWidth: 640,
    desiredCssHeight: 900
  })
  const bounds = maxNotifierBounds({ width: 800, height: 600 }, 16, 16, 90)
  assert.equal(bounds.maxWinW, 800 - 32)
  assert.equal(bounds.maxWinH, Math.round((600 * 90) / 100))
  assert.ok(smallDisplay.winW <= 800 - 32)
  assert.ok(smallDisplay.winH <= 600 - 32)
  assert.equal(smallDisplay.winH, bounds.maxWinH)
})

test('compact action buttons activate automatically below each shipped locale threshold', () => {
  const localesDir = path.resolve(process.cwd(), 'src/shared/locales')
  const files = fs.readdirSync(localesDir).filter((file) => file.endsWith('.json'))
  assert.equal(files.length, 6)

  for (const file of files) {
    const catalog = JSON.parse(fs.readFileSync(path.join(localesDir, file), 'utf-8')) as {
      notifier: { markRead: string; mute: string; view: string; open: string }
    }
    const threshold = minLabeledActionsWidth(catalog.notifier)
    assert.ok(threshold >= 360 && threshold <= 640, `${file} threshold ${threshold} out of range`)

    assert.equal(
      shouldUseCompactActionButtons({
        displayMode: 'detailed',
        effectiveLogicalWidth: 360,
        labels: catalog.notifier
      }),
      true,
      `${file} should compact action buttons at 360px`
    )
    assert.equal(
      shouldUseCompactActionButtons({
        displayMode: 'detailed',
        effectiveLogicalWidth: 640,
        labels: catalog.notifier
      }),
      false,
      `${file} should show labeled action buttons at 640px`
    )
    assert.equal(
      shouldUseCompactActionButtons({
        displayMode: 'compact',
        effectiveLogicalWidth: 640,
        labels: catalog.notifier
      }),
      true,
      `${file} compact displayMode always uses icon-only action buttons`
    )
  }
})
