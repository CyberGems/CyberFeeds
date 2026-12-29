import assert from 'node:assert/strict'
import { test } from 'node:test'
import './helpers/dom.mts'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'

const windowApi = {
  respondCloseChoice: async (_action: 'tray' | 'quit', _remember: boolean): Promise<void> => {},
  saveSettings: async (): Promise<void> => {}
}
;(globalThis as unknown as { window: { api: typeof windowApi } }).window.api = windowApi
const closeChoices: Array<{ action: string; remember: boolean }> = []
windowApi.respondCloseChoice = async (action, remember) => {
  closeChoices.push({ action, remember })
}

const { default: CloseDialog } = await import('../src/renderer/src/components/CloseDialog.tsx')

function press(target: EventTarget, key: string): void {
  const event = new window.Event('keydown', { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'key', { value: key })
  target.dispatchEvent(event)
}

test('CloseDialog ignores Enter on its checkbox and still handles Enter on the dialog body', async () => {
  closeChoices.length = 0
  const root = createRoot(document.getElementById('root')!)
  let closed = 0
  await act(async () => {
    root.render(
      React.createElement(CloseDialog, {
        isOpen: true,
        onClose: () => {
          closed += 1
        }
      })
    )
  })

  const checkbox = document.querySelector<HTMLInputElement>('.close-dialog-checkbox')!
  checkbox.focus()
  await act(async () => press(checkbox, 'Enter'))
  assert.equal(closed, 0)
  assert.equal(closeChoices.length, 0)

  document.body.focus()
  await act(async () => press(document.querySelector('.close-dialog')!, 'Enter'))
  assert.equal(closed, 1)
  assert.deepEqual(closeChoices, [{ action: 'tray', remember: false }])

  await act(async () => {
    root.unmount()
  })
})
