// Integration test: a host opens the real ConfirmDialog, the dialog focuses its
// confirm button, and Enter is simulated the way a browser resolves it (the
// keydown plus the button's native activation) to prove the action runs once.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import './helpers/dom.mts'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import ConfirmDialog from '../src/renderer/src/components/ConfirmDialog.tsx'

function pressEnter(target: EventTarget): void {
  const event = new window.Event('keydown', { bubbles: true, cancelable: true })
  for (const [key, value] of Object.entries({
    key: 'Enter',
    shiftKey: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false
  })) {
    Object.defineProperty(event, key, { value })
  }
  target.dispatchEvent(event)
}

test('Enter on the focused confirm button runs the action exactly once', async () => {
  const root = createRoot(document.getElementById('root')!)
  let confirms = 0

  function Host(): React.JSX.Element {
    const [open, setOpen] = React.useState(true)
    return React.createElement(ConfirmDialog, {
      isOpen: open,
      title: 'Delete?',
      message: 'Sure?',
      onConfirm: () => {
        confirms++
        setOpen(false)
      },
      onCancel: () => setOpen(false)
    })
  }

  await act(async () => {
    root.render(React.createElement(Host))
  })

  const confirmButton = document.querySelector<HTMLButtonElement>('.confirm-dialog-btn-primary')!
  assert.equal(document.activeElement, confirmButton, 'the dialog should focus its confirm button')

  // The document listener leaves Enter on a control to the control...
  await act(async () => pressEnter(confirmButton))
  assert.equal(confirms, 0)

  // ...and the button's native activation is the only action.
  await act(async () => confirmButton.click())
  assert.equal(confirms, 1)
  assert.equal(document.querySelector('.confirm-dialog'), null)

  await act(async () => {
    root.unmount()
  })
})

test('Enter outside a control still confirms', async () => {
  const root = createRoot(document.getElementById('root')!)
  let confirms = 0
  await act(async () => {
    root.render(
      React.createElement(ConfirmDialog, {
        isOpen: true,
        title: 'Delete?',
        message: 'Sure?',
        onConfirm: () => confirms++,
        onCancel: () => {}
      })
    )
  })

  await act(async () => pressEnter(document.body))
  assert.equal(confirms, 1)

  await act(async () => {
    root.unmount()
  })
})
