import path from 'node:path'
import { DEFAULT_SETTINGS, type AppSettings } from '../shared/types'
import { normalizeInterfaceScale } from '../shared/interface-scale'
import { normalizeNotificationScale, normalizeNotificationWidth } from '../shared/notification-size'
import { normalizeShortcuts } from '../shared/shortcuts'
import { normalizeColorIntensity, normalizeTintId } from '../shared/tints'

const MAX_SETTINGS_PATH_LENGTH = 4096

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isSafeSettingsPath(value: unknown): boolean {
  return (
    value === '' ||
    (typeof value === 'string' &&
      value.length <= MAX_SETTINGS_PATH_LENGTH &&
      path.isAbsolute(value))
  )
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((entry): entry is string => typeof entry === 'string')
}

/**
 * Sanitizes the settings object received over IPC.
 *
 * The renderer sends the whole settings object, and several fields reach real
 * capabilities: paths are executed or written, lists are iterated with
 * `.map()`/`.includes()`, and the tray reads the shortcuts at startup. Every
 * nested value is coerced to the shape the rest of the main process assumes,
 * never to whatever type the payload happens to carry.
 */
export function sanitizeIncomingSettings(settings: unknown): AppSettings | null {
  if (!isRecord(settings)) return null

  const merged = { ...DEFAULT_SETTINGS, ...settings } as AppSettings

  if (!isSafeSettingsPath(merged.customBrowserPath)) {
    merged.customBrowserPath = DEFAULT_SETTINGS.customBrowserPath
  }

  const notifications = (isRecord(merged.notifications) ? merged.notifications : {}) as Partial<
    AppSettings['notifications']
  >
  const soundFile =
    typeof notifications.soundFile === 'string' && isSafeSettingsPath(notifications.soundFile)
      ? notifications.soundFile
      : DEFAULT_SETTINGS.notifications.soundFile
  merged.notifications = {
    ...DEFAULT_SETTINGS.notifications,
    ...notifications,
    soundFile,
    popupScale: normalizeNotificationScale(notifications.popupScale),
    popupWidth: normalizeNotificationWidth(notifications.popupWidth),
    feedFilters: stringArray(notifications.feedFilters),
    keywordFilters: stringArray(notifications.keywordFilters)
  }

  const filters = (isRecord(merged.filters) ? merged.filters : {}) as Partial<
    AppSettings['filters']
  >
  merged.filters = {
    ...DEFAULT_SETTINGS.filters,
    ...filters,
    muteKeywords: stringArray(filters.muteKeywords),
    priorityKeywords: stringArray(filters.priorityKeywords),
    muteAction: filters.muteAction === 'autoRead' ? 'autoRead' : 'hide'
  }

  const autoBackup = (isRecord(merged.autoBackup) ? merged.autoBackup : {}) as Partial<
    AppSettings['autoBackup']
  >
  const customPath =
    typeof autoBackup.customPath === 'string' && isSafeSettingsPath(autoBackup.customPath)
      ? autoBackup.customPath
      : DEFAULT_SETTINGS.autoBackup.customPath
  merged.autoBackup = {
    ...DEFAULT_SETTINGS.autoBackup,
    ...autoBackup,
    customPath
  }

  merged.recentSearches = stringArray(merged.recentSearches)
  merged.interfaceScale = normalizeInterfaceScale(merged.interfaceScale)
  merged.shortcuts = normalizeShortcuts(merged.shortcuts)

  const interval = merged.pollingInterval
  merged.pollingInterval =
    typeof interval === 'number' && Number.isFinite(interval)
      ? Math.min(1440, Math.max(1, Math.floor(interval)))
      : DEFAULT_SETTINGS.pollingInterval
  // The renderer sends the whole settings object, so a tint it does not know
  // (a downgrade, a hand-edited profile) must not reach the database.
  merged.tint = normalizeTintId(merged.tint)
  merged.colorIntensity = normalizeColorIntensity(merged.colorIntensity)
  return merged
}

/**
 * Sanitizes settings restored from a backup before they are written.
 *
 * A backup file is untrusted input: it must not be able to set executable
 * paths or other dangerous fields that `settings:save` already rejects.
 */
export function sanitizeRestoredSettings(current: AppSettings, incoming: unknown): AppSettings {
  if (!isRecord(incoming)) return current
  return sanitizeIncomingSettings({ ...current, ...incoming }) ?? current
}
