import { create } from 'zustand'
import { getTranslations } from '@shared/translations'
import { resolveLanguage } from '@shared/languages'
import type { AppSettings } from '../types'
import { DEFAULT_SETTINGS } from '../types'
import { normalizeShortcuts } from '@shared/shortcuts'
import { useToastsStore } from './toasts.store'

interface SettingsState {
  settings: AppSettings
  loaded: boolean

  load: () => Promise<void>
  save: (s: AppSettings) => Promise<void>
  update: (partial: Partial<AppSettings>) => void
  togglePolling: () => Promise<void>
  setFeedNotificationMuted: (feedIds: string[], muted: boolean) => void
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  loaded: false,

  load: async () => {
    const settings = await window.api.getSettings()
    const merged: AppSettings = {
      ...DEFAULT_SETTINGS,
      ...settings,
      notifications: {
        ...DEFAULT_SETTINGS.notifications,
        ...settings.notifications
      },
      filters: {
        ...DEFAULT_SETTINGS.filters,
        ...settings.filters
      },
      shortcuts: normalizeShortcuts(settings.shortcuts),
      autoBackup: {
        ...DEFAULT_SETTINGS.autoBackup,
        ...settings.autoBackup
      }
    }
    set({ settings: merged, loaded: true })
  },

  save: async (s) => {
    set({ settings: s })
    await window.api.saveSettings(s)
  },

  update: (partial) => {
    const updated = { ...get().settings, ...partial }
    set({ settings: updated })
    // Fire and forget, but not silently: a lost write would look applied.
    window.api.saveSettings(updated).catch((error: unknown) => {
      console.error('[Settings] Failed to save settings:', error)
      const language = resolveLanguage(get().settings.language)
      useToastsStore.getState().show({
        title: getTranslations(language).common.updateFailed,
        variant: 'error'
      })
    })
  },

  togglePolling: async () => {
    const res = await window.api.togglePolling()
    if (res?.ok && typeof res.pollingEnabled === 'boolean') {
      set((s) => ({ settings: { ...s.settings, pollingEnabled: res.pollingEnabled } }))
    }
  },

  setFeedNotificationMuted: (feedIds, muted) => {
    if (feedIds.length === 0) return
    const s = get().settings
    const next = new Set(s.notifications.feedFilters ?? [])
    for (const id of feedIds) {
      if (muted) next.add(id)
      else next.delete(id)
    }
    get().update({
      notifications: { ...s.notifications, feedFilters: [...next] }
    })
  }
}))
