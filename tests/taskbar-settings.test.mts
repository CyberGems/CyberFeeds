import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import path from 'node:path'
import { test } from 'node:test'
import {
  TASKBAR_SETTINGS_URI,
  openTaskbarIconSettings,
  resolveOpenTaskbarSettingsExe
} from '../src/main/taskbar-settings.ts'

test('resolveOpenTaskbarSettingsExe prefers unpacked resources and returns null when missing', () => {
  const unpacked = path.join(
    'C:\\App\\resources',
    'app.asar.unpacked',
    'resources',
    'open-taskbar-settings.exe'
  )
  const devPath = path.join('C:\\Repo\\out\\main', '../../resources/open-taskbar-settings.exe')

  assert.equal(
    resolveOpenTaskbarSettingsExe(
      { resourcesPath: 'C:\\App\\resources', mainDir: 'C:\\Repo\\out\\main', appPath: 'C:\\Repo' },
      (candidate) => candidate === unpacked
    ),
    unpacked
  )

  assert.equal(
    resolveOpenTaskbarSettingsExe(
      { resourcesPath: 'C:\\App\\resources', mainDir: 'C:\\Repo\\out\\main', appPath: 'C:\\Repo' },
      (candidate) => candidate === devPath
    ),
    devPath
  )

  assert.equal(
    resolveOpenTaskbarSettingsExe(
      { resourcesPath: 'C:\\App\\resources', mainDir: 'C:\\Repo\\out\\main', appPath: 'C:\\Repo' },
      () => false
    ),
    null
  )
})

test('openTaskbarIconSettings spawns the native helper on Windows when available', async () => {
  const devPath = path.join('C:\\Repo\\out\\main', '../../resources/open-taskbar-settings.exe')
  const externalCalls: string[] = []
  let spawnedCommand = ''
  let unrefCalled = false

  const mode = await openTaskbarIconSettings({
    platform: 'win32',
    mainDir: 'C:\\Repo\\out\\main',
    exists: (candidate) => candidate === devPath,
    openExternal: (uri) => {
      externalCalls.push(uri)
    },
    spawnHelper: (command) => {
      spawnedCommand = command
      const emitter = new EventEmitter() as EventEmitter & { unref: () => void }
      emitter.unref = () => {
        unrefCalled = true
      }
      return emitter as never
    }
  })

  assert.equal(mode, 'native')
  assert.equal(spawnedCommand, devPath)
  assert.equal(unrefCalled, true)
  assert.deepEqual(externalCalls, [])
})

test('openTaskbarIconSettings falls back to ms-settings:taskbar when helper is missing or non-Windows', async () => {
  const externalCalls: string[] = []

  const missingMode = await openTaskbarIconSettings({
    platform: 'win32',
    mainDir: 'C:\\Repo\\out\\main',
    exists: () => false,
    openExternal: (uri) => {
      externalCalls.push(uri)
    }
  })

  const nonWinMode = await openTaskbarIconSettings({
    platform: 'linux',
    mainDir: 'C:\\Repo\\out\\main',
    exists: () => true,
    openExternal: (uri) => {
      externalCalls.push(uri)
    }
  })

  assert.equal(missingMode, 'uri')
  assert.equal(nonWinMode, 'uri')
  assert.deepEqual(externalCalls, [TASKBAR_SETTINGS_URI, TASKBAR_SETTINGS_URI])
})
