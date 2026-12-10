import assert from 'node:assert/strict'
import { test } from 'node:test'
import './helpers/dom.mts'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import ConfirmDialog from '../src/renderer/src/components/ConfirmDialog.tsx'
import AlertDialog from '../src/renderer/src/components/AlertDialog.tsx'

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

test('ConfirmDialog confirms once on Enter and leaves Enter on buttons alone', async () => {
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

  // Enter outside a control runs the dialog action once.
  await act(async () => pressEnter(document.body))
  assert.equal(confirms, 1)

  // Enter on a button is the button's native activation, not the dialog's.
  await act(async () => pressEnter(document.querySelector('.confirm-dialog-btn-primary')!))
  assert.equal(confirms, 1)

  await act(async () => {
    root.unmount()
  })
})

test('AlertDialog closes once on Enter and leaves Enter on its button alone', async () => {
  const root = createRoot(document.getElementById('root')!)
  let closes = 0
  await act(async () => {
    root.render(
      React.createElement(AlertDialog, {
        isOpen: true,
        title: 'Saved',
        message: 'All good',
        onClose: () => closes++
      })
    )
  })

  await act(async () => pressEnter(document.body))
  assert.equal(closes, 1)

  await act(async () => pressEnter(document.querySelector('.alert-dialog-btn-primary')!))
  assert.equal(closes, 1)

  await act(async () => {
    root.unmount()
  })
})

test('closing the confirm dialog returns focus to the trigger', async () => {
  const root = createRoot(document.getElementById('root')!)
  function Host(): React.JSX.Element {
    const [open, setOpen] = React.useState(false)
    return React.createElement(
      React.Fragment,
      null,
      React.createElement('button', { id: 'trigger', onClick: () => setOpen(true) }, 'Open'),
      React.createElement(ConfirmDialog, {
        isOpen: open,
        title: 'T',
        message: 'M',
        onConfirm: () => setOpen(false),
        onCancel: () => setOpen(false)
      })
    )
  }

  await act(async () => {
    root.render(React.createElement(Host))
  })

  const trigger = document.getElementById('trigger') as HTMLButtonElement
  await act(async () => {
    trigger.focus()
    trigger.click()
  })
  assert.ok(document.querySelector('.confirm-dialog'))

  await act(async () => pressEnter(document.body))

  assert.equal(document.querySelector('.confirm-dialog'), null)
  assert.equal(document.activeElement?.id, 'trigger')
  await act(async () => {
    root.unmount()
  })
})
