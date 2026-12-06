// Runs on Node 22.18 or newer: the test imports the TypeScript module directly
// and relies on Node's built-in type stripping (declared in package.json engines).
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { DB_FILENAME, LEGACY_DB_FILENAME, resolveDbPath } from '../src/main/db-file.ts'

function tempProfile(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cyberfeeds-db-'))
}

function write(file: string, content: string): void {
  fs.writeFileSync(file, content)
}

test('a fresh profile opens the app-named database and creates nothing', () => {
  const dir = tempProfile()
  assert.equal(resolveDbPath(dir), path.join(dir, DB_FILENAME))
  assert.deepEqual(fs.readdirSync(dir), [])
  fs.rmSync(dir, { recursive: true, force: true })
})

test('the misspelled database and its WAL move to the app name', () => {
  const dir = tempProfile()
  const legacy = path.join(dir, LEGACY_DB_FILENAME)
  write(legacy, 'articles')
  write(`${legacy}-wal`, 'wal')
  write(`${legacy}-shm`, 'shm')

  const resolved = resolveDbPath(dir)

  assert.equal(resolved, path.join(dir, DB_FILENAME))
  assert.equal(fs.readFileSync(resolved, 'utf-8'), 'articles')
  assert.equal(fs.readFileSync(`${resolved}-wal`, 'utf-8'), 'wal')
  assert.equal(fs.readFileSync(`${resolved}-shm`, 'utf-8'), 'shm')
  assert.equal(fs.existsSync(legacy), false)
  assert.equal(fs.existsSync(`${legacy}-wal`), false)
  fs.rmSync(dir, { recursive: true, force: true })
})

test('an empty leftover under the new name does not block the migration', () => {
  const dir = tempProfile()
  const legacy = path.join(dir, LEGACY_DB_FILENAME)
  write(legacy, 'articles')
  write(path.join(dir, DB_FILENAME), '')

  const resolved = resolveDbPath(dir)

  assert.equal(fs.readFileSync(resolved, 'utf-8'), 'articles')
  assert.equal(fs.existsSync(legacy), false)
  fs.rmSync(dir, { recursive: true, force: true })
})

test('a database already on the new name wins and the legacy file stays untouched', () => {
  const dir = tempProfile()
  const current = path.join(dir, DB_FILENAME)
  const legacy = path.join(dir, LEGACY_DB_FILENAME)
  write(current, 'current')
  write(legacy, 'legacy')

  assert.equal(resolveDbPath(dir), current)
  assert.equal(fs.readFileSync(current, 'utf-8'), 'current')
  assert.equal(fs.readFileSync(legacy, 'utf-8'), 'legacy')
  fs.rmSync(dir, { recursive: true, force: true })
})
