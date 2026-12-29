import assert from 'node:assert/strict'
import { test } from 'node:test'
import './helpers/dom.mts'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { useModalFocus } from '../src/renderer/src/hooks/useModalFocus.ts'

function Dialog(): React.JSX.Element {
  const ref = useModalFocus<HTMLDivElement>()
  return React.createElement(
    'div',
    { ref, id: 'dialog' },
    React.createElement('button', { id: 'first' }, 'First'),
    React.createElement('button', { id: 'last' }, 'Last')
  )
}

/** linkedom has no KeyboardEvent constructor, so the key is set by hand. */
function pressTab(shiftKey = false): void {
  const event = new window.Event('keydown', { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'key', { value: 'Tab' })
  Object.defineProperty(event, 'shiftKey', { value: shiftKey })
  const target = document.getElementById('dialog') ?? document.body
  target.dispatchEvent(event)
}

test('useModalFocus focuses the first control and traps Tab', async () => {
  const outside = document.createElement('button')
  outside.id = 'outside'
  document.body.appendChild(outside)
  outside.focus()

  const root = createRoot(document.getElementById('root')!)
  await act(async () => {
    root.render(React.createElement(Dialog))
  })

  assert.equal(document.activeElement?.id, 'first')

  // Tab on the last element wraps to the first.
  document.getElementById('last')!.focus()
  await act(async () => pressTab())
  assert.equal(document.activeElement?.id, 'first')

  // Shift+Tab on the first wraps to the last.
  await act(async () => pressTab(true))
  assert.equal(document.activeElement?.id, 'last')

  // Closing restores the focus to what was focused before.
  await act(async () => {
    root.unmount()
  })
  assert.equal(document.activeElement?.id, 'outside')

  // Tab with focus outside the dialog still enters the first control.
  const root2 = createRoot(document.getElementById('root')!)
  await act(async () => {
    root2.render(React.createElement(Dialog))
  })
  outside.focus()
  await act(async () => pressTab())
  assert.equal(document.activeElement?.id, 'first')
  await act(async () => {
    root2.unmount()
  })
  outside.remove()
})
