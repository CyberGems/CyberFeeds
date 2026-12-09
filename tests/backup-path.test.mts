import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { resolveBackupFilePath } from '../src/main/backup-path.ts'

const BACKUP_DIR = path.join(os.tmpdir(), 'cyberfeeds-backups')

test('accepts a JSON backup inside the backup directory', () => {
  const file = path.join(BACKUP_DIR, 'cyberfeeds_backup_2026.json')
  assert.equal(resolveBackupFilePath(file, BACKUP_DIR), path.resolve(file))
})

test('accepts a nested JSON backup inside the backup directory', () => {
  const file = path.join(BACKUP_DIR, 'old', 'cyberfeeds_backup_1.json')
  assert.equal(resolveBackupFilePath(file, BACKUP_DIR), path.resolve(file))
})

test('rejects a path that escapes with ..', () => {
  assert.equal(resolveBackupFilePath(path.join(BACKUP_DIR, '..', 'secrets.json'), BACKUP_DIR), null)
})

test('rejects an absolute path outside the backup directory', () => {
  const outside = path.join(os.tmpdir(), 'other', 'backup.json')
  assert.equal(resolveBackupFilePath(outside, BACKUP_DIR), null)
})

test('rejects the backup directory itself', () => {
  assert.equal(resolveBackupFilePath(BACKUP_DIR, BACKUP_DIR), null)
})

test('rejects non-JSON files', () => {
  assert.equal(resolveBackupFilePath(path.join(BACKUP_DIR, 'notes.txt'), BACKUP_DIR), null)
  assert.equal(resolveBackupFilePath(path.join(BACKUP_DIR, 'db.sqlite'), BACKUP_DIR), null)
})

test('rejects empty or non-string input', () => {
  assert.equal(resolveBackupFilePath('', BACKUP_DIR), null)
  assert.equal(resolveBackupFilePath('   ', BACKUP_DIR), null)
  assert.equal(resolveBackupFilePath(null, BACKUP_DIR), null)
  assert.equal(resolveBackupFilePath({ path: 'x.json' }, BACKUP_DIR), null)
})
