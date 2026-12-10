import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PendingRequests } from '../src/main/pending-requests.ts'

test('settles a request with its reply', async () => {
  const pending = new PendingRequests<string>()
  const reply = new Promise<string>((resolve) =>
    pending.request('a', resolve, 1000, () => 'timeout')
  )

  assert.equal(pending.settle('a', 'hello'), true)
  assert.equal(await reply, 'hello')
  assert.equal(pending.size, 0)
})

test('resolves with the timeout value and drops the entry', async () => {
  const pending = new PendingRequests<string>()
  const reply = new Promise<string>((resolve) => pending.request('a', resolve, 5, () => 'timeout'))

  assert.equal(await reply, 'timeout')
  assert.equal(pending.size, 0)
  // A late reply after the timeout is ignored.
  assert.equal(pending.settle('a', 'late'), false)
})

test('failAll resolves every pending request and reports the count', async () => {
  const pending = new PendingRequests<string>()
  const first = new Promise<string>((resolve) =>
    pending.request('a', resolve, 1000, () => 'timeout')
  )
  const second = new Promise<string>((resolve) =>
    pending.request('b', resolve, 1000, () => 'timeout')
  )

  assert.equal(pending.failAll('worker died'), 2)
  assert.equal(await first, 'worker died')
  assert.equal(await second, 'worker died')
  assert.equal(pending.size, 0)
})

test('settling an unknown request returns false', () => {
  const pending = new PendingRequests<string>()
  assert.equal(pending.settle('missing', 'x'), false)
  assert.equal(pending.failAll('x'), 0)
})

test('a request settles only once even if replied and failed', async () => {
  const pending = new PendingRequests<string>()
  const values: string[] = []
  const reply = new Promise<string>((resolve) =>
    pending.request(
      'a',
      (value) => {
        values.push(value)
        resolve(value)
      },
      1000,
      () => 'timeout'
    )
  )

  pending.settle('a', 'first')
  pending.failAll('second')
  assert.equal(await reply, 'first')
  assert.deepEqual(values, ['first'])
})
