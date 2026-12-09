import path from 'node:path'

/**
 * Resolves a backup path supplied by the renderer.
 *
 * Restore and delete are reachable from the UI, but the path crosses the
 * sandbox: without this check a compromised renderer could read or delete any
 * file on disk. Only JSON files that resolve inside the backup directory are
 * accepted; anything else returns null.
 */
export function resolveBackupFilePath(filePath: unknown, backupDirectory: string): string | null {
  if (typeof filePath !== 'string' || filePath.trim() === '') return null
  if (!/\.json$/i.test(filePath)) return null

  const directory = path.resolve(backupDirectory)
  const target = path.resolve(filePath)
  const relative = path.relative(directory, target)
  if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) return null
  return target
}
