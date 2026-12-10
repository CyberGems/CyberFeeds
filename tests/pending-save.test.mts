import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createPendingSave } from '../src/renderer/src/lib/pending-save.ts'

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

test('flush runs the scheduled work immediately and only once', () => {
  const pending = createPendingSave()
  const runs: string[] = []
  pending.schedule(() => runs.push('save'), 10_000)

  pending.flush()
  pending.flush()

  assert.deepEqual(runs, ['save'])
})

test('a new schedule replaces the previous one', () => {
  const pending = createPendingSave()
  const runs: string[] = []
  pending.schedule(() => runs.push('first'), 10_000)
  pending.schedule(() => runs.push('second'), 10_000)

  pending.flush()

  assert.deepEqual(runs, ['second'])
})

test('cancel drops the scheduled work', async () => {
  const pending = createPendingSave()
  const runs: string[] = []
  pending.schedule(() => runs.push('save'), 5)
  pending.cancel()

  await wait(20)
  pending.flush()
  assert.deepEqual(runs, [])
})

test('the run fires after the delay and flush then does nothing', async () => {
  const pending = createPendingSave()
  const runs: string[] = []
  pending.schedule(() => runs.push('save'), 5)

  await wait(20)
  pending.flush()
  assert.deepEqual(runs, ['save'])
})

test('flush without scheduled work does nothing', () => {
  const pending = createPendingSave()
  assert.doesNotThrow(() => pending.flush())
})
