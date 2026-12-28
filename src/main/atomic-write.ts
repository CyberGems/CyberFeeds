import fs from 'node:fs'

/**
 * Writes a file through a temporary sibling and renames it into place, so a
 * crash or power cut never leaves a half-written backup that the next import
 * rejects. The temporary file is removed if anything fails.
 */
export function writeFileAtomicSync(
  filePath: string,
  data: string | Buffer,
  encoding: BufferEncoding = 'utf-8'
): void {
  const tmpPath = `${filePath}.tmp`
  try {
    fs.writeFileSync(tmpPath, data, encoding)
    fs.renameSync(tmpPath, filePath)
  } catch (error) {
    try {
      fs.rmSync(tmpPath, { force: true })
    } catch {
      /* best effort */
    }
    throw error
  }
}
