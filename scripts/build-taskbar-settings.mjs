import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const output = path.join(root, 'resources', 'open-taskbar-settings.exe')
const source = path.join(root, 'resources', 'OpenTaskbarSettings.cs')

if (process.platform !== 'win32') {
  if (!existsSync(output)) {
    throw new Error('The Windows taskbar settings helper binary is missing.')
  }
  console.log('Using the checked-in taskbar settings helper binary.')
} else {
  const windows = process.env.SystemRoot || 'C:\\Windows'
  const frameworkDir = ['Framework64', 'Framework']
    .map((framework) => path.join(windows, 'Microsoft.NET', framework, 'v4.0.30319'))
    .find((dir) => existsSync(path.join(dir, 'csc.exe')))
  if (!frameworkDir) {
    throw new Error(
      'The .NET Framework C# compiler is required to build the taskbar settings helper.'
    )
  }
  const compiler = path.join(frameworkDir, 'csc.exe')
  execFileSync(
    compiler,
    [
      '/nologo',
      '/target:winexe',
      '/platform:anycpu',
      '/optimize+',
      `/r:${path.join(frameworkDir, 'WPF', 'UIAutomationClient.dll')}`,
      `/r:${path.join(frameworkDir, 'WPF', 'UIAutomationTypes.dll')}`,
      `/out:${output}`,
      source
    ],
    { stdio: 'inherit', windowsHide: true }
  )
  console.log('Built resources/open-taskbar-settings.exe')
}
