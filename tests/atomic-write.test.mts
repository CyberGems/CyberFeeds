import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { writeFileAtomicSync } from '../src/main/atomic-write.ts'

test('writeFileAtomicSync writes through a temporary file and replaces the target', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberfeeds-atomic-'))
  try {
    const target = path.join(dir, 'backup.json')
    fs.writeFileSync(target, 'old')
    writeFileAtomicSync(target, '{"ok":true}')
    assert.equal(fs.readFileSync(target, 'utf8'), '{"ok":true}')
    assert.equal(fs.existsSync(`${target}.tmp`), false)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
