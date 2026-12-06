import fs from 'fs'
import path from 'path'

// The database is named after the app. Builds up to v1.33 stored it as
// cybersfeeds.db, a misspelling, so an existing file is migrated once on start.
export const DB_FILENAME = 'CyberFeeds.db'
export const LEGACY_DB_FILENAME = 'cybersfeeds.db'

// SQLite keeps the write-ahead log and the shared-memory index next to the
// database and derives their names from it, so they move together with it.
const DB_SIDECAR_SUFFIXES = ['', '-wal', '-shm']

function moveLegacyDb(dbPath: string, legacyPath: string): string {
  if (fs.existsSync(dbPath)) {
    // Windows treats CyberFeeds.db and cyberfeeds.db as the same file, so an
    // empty leftover under the old spelling can block the rename. It holds no
    // data while the legacy file does, so the empty one goes.
    if (fs.statSync(dbPath).size === 0 && fs.statSync(legacyPath).size > 0) {
      fs.rmSync(dbPath, { force: true })
    } else {
      console.warn(
        `[db] Both ${DB_FILENAME} and ${LEGACY_DB_FILENAME} exist, keeping ${DB_FILENAME}`
      )
      return dbPath
    }
  }

  const moved: string[] = []
  try {
    for (const suffix of DB_SIDECAR_SUFFIXES) {
      const from = legacyPath + suffix
      if (!fs.existsSync(from)) continue
      fs.renameSync(from, dbPath + suffix)
      moved.push(suffix)
    }
    console.log(`[db] Renamed ${LEGACY_DB_FILENAME} to ${DB_FILENAME}`)
    return dbPath
  } catch (err) {
    // Roll back so the database and its WAL never end up split across two names.
    for (const suffix of moved) {
      try {
        fs.renameSync(dbPath + suffix, legacyPath + suffix)
      } catch {
        /* best effort */
      }
    }
    console.warn(`[db] Could not rename ${LEGACY_DB_FILENAME}, keeping the legacy name:`, err)
    return legacyPath
  }
}

// Returns the database path for a profile directory, renaming the misspelled
// legacy file first. A failed rename falls back to the legacy path instead of
// starting over with an empty database.
export function resolveDbPath(dir: string): string {
  const dbPath = path.join(dir, DB_FILENAME)
  const legacyPath = path.join(dir, LEGACY_DB_FILENAME)
  if (!fs.existsSync(legacyPath)) return dbPath
  return moveLegacyDb(dbPath, legacyPath)
}
