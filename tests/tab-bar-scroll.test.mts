import assert from 'node:assert/strict'
import { test } from 'node:test'
import { computeClippedTabScrollDelta } from '../src/shared/tab-bar-scroll.ts'

test('computeClippedTabScrollDelta returns 0 when the tab already fits within tolerance', () => {
  const strip = { left: 100, right: 600 }
  assert.equal(computeClippedTabScrollDelta({ left: 120, right: 280 }, strip), 0)
  assert.equal(computeClippedTabScrollDelta({ left: 99.5, right: 600.8 }, strip), 0)
})

test('computeClippedTabScrollDelta reveals a right-clipped tab with padding', () => {
  const strip = { left: 100, right: 600 }
  assert.equal(computeClippedTabScrollDelta({ left: 480, right: 635 }, strip), 39)
})

test('computeClippedTabScrollDelta reveals a left-clipped tab with padding', () => {
  const strip = { left: 100, right: 600 }
  assert.equal(computeClippedTabScrollDelta({ left: 62, right: 220 }, strip), -42)
})

test('computeClippedTabScrollDelta clamps padding in tight strips so opposite edge stays visible', () => {
  const strip = { left: 100, right: 262 } // 162px wide
  const rightClipped = { left: 130, right: 290 } // 160px wide -> 1px max padding each side
  assert.equal(computeClippedTabScrollDelta(rightClipped, strip), 29)
})

test('computeClippedTabScrollDelta returns 0 for invalid sizes or tabs clipped on both sides', () => {
  const strip = { left: 100, right: 250 }
  assert.equal(computeClippedTabScrollDelta({ left: 90, right: 260 }, strip), 0)
  assert.equal(computeClippedTabScrollDelta({ left: 100, right: 100 }, strip), 0)
  assert.equal(computeClippedTabScrollDelta({ left: 100, right: 200 }, { left: 10, right: 10 }), 0)
})
