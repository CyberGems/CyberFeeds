import assert from 'node:assert/strict'
import { test } from 'node:test'
import './helpers/dom.mts'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import Tooltip from '../src/renderer/src/components/Tooltip.tsx'

test('visible tooltips share one watchdog interval and clear it when none remain', async () => {
  Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true })
  Object.defineProperty(window, 'innerHeight', { value: 768, configurable: true })
  let intervals = 0
  let clears = 0
  const originalSetInterval = globalThis.setInterval
  const originalClearInterval = globalThis.clearInterval
  const setSpy = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
    intervals += 1
    return originalSetInterval(handler, timeout, ...args)
  }) as typeof setInterval
  const clearSpy = ((id: ReturnType<typeof setInterval> | undefined) => {
    clears += 1
    return originalClearInterval(id)
  }) as typeof clearInterval
  globalThis.setInterval = setSpy
  globalThis.clearInterval = clearSpy

  const root = createRoot(document.getElementById('root')!)
  try {
    await act(async () => {
      root.render(
        React.createElement(
          React.Fragment,
          null,
          React.createElement(
            Tooltip,
            { label: 'One' },
            React.createElement('button', { id: 'tip-one' }, '1')
          ),
          React.createElement(
            Tooltip,
            { label: 'Two' },
            React.createElement('button', { id: 'tip-two' }, '2')
          )
        )
      )
    })
    const focus = (id: string): void => {
      const button = document.getElementById(id)!
      button.dispatchEvent(new window.Event('focusin', { bubbles: true }))
    }
    await act(async () => {
      focus('tip-one')
    })
    await act(async () => {
      focus('tip-two')
    })
    assert.equal(intervals, 1, 'two visible tooltips must start only one poll')
    assert.ok(document.querySelectorAll('[role="tooltip"]').length >= 1)

    await act(async () => {
      root.unmount()
    })
    assert.equal(clears, 1, 'the shared poll must stop when the last tooltip closes')
  } finally {
    globalThis.setInterval = originalSetInterval
    globalThis.clearInterval = originalClearInterval
  }
})
