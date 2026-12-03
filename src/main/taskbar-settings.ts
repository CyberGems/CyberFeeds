import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

export const TASKBAR_SETTINGS_URI = 'ms-settings:taskbar'

export interface TaskbarSettingsPaths {
  resourcesPath?: string
  appPath?: string
  mainDir?: string
}

export interface OpenTaskbarSettingsOptions extends TaskbarSettingsPaths {
  platform?: NodeJS.Platform
  openExternal: (uri: string) => Promise<void> | void
  spawnHelper?: (command: string, args: readonly string[], options: SpawnOptions) => ChildProcess
  exists?: (candidate: string) => boolean
}

export function resolveOpenTaskbarSettingsExe(
  paths: TaskbarSettingsPaths,
  exists: (candidate: string) => boolean = fs.existsSync
): string | null {
  const resourcesPath = paths.resourcesPath ?? ''
  const appPath = paths.appPath ?? ''
  const mainDir = paths.mainDir ?? ''
  const candidates = [
    resourcesPath
      ? path.join(resourcesPath, 'app.asar.unpacked', 'resources', 'open-taskbar-settings.exe')
      : '',
    resourcesPath ? path.join(resourcesPath, 'resources', 'open-taskbar-settings.exe') : '',
    resourcesPath ? path.join(resourcesPath, 'open-taskbar-settings.exe') : '',
    mainDir ? path.join(mainDir, '../../resources/open-taskbar-settings.exe') : '',
    appPath ? path.join(appPath, 'resources', 'open-taskbar-settings.exe') : ''
  ].filter(Boolean)

  for (const candidate of candidates) {
    try {
      if (exists(candidate)) return candidate
    } catch {
      // Ignore inaccessible candidate paths and continue checking fallbacks.
    }
  }
  return null
}

export async function openTaskbarIconSettings(
  options: OpenTaskbarSettingsOptions
): Promise<'native' | 'uri'> {
  const platform = options.platform ?? process.platform
  if (platform === 'win32') {
    const helperPath = resolveOpenTaskbarSettingsExe(options, options.exists)
    if (helperPath) {
      const spawnHelper = options.spawnHelper ?? spawn
      try {
        const child = spawnHelper(helperPath, [], {
          detached: true,
          stdio: 'ignore',
          windowsHide: true
        })
        child.once('error', () => {
          void options.openExternal(TASKBAR_SETTINGS_URI)
        })
        child.unref()
        return 'native'
      } catch {
        // Fall back to the settings URI below.
      }
    }
  }

  await options.openExternal(TASKBAR_SETTINGS_URI)
  return 'uri'
}
