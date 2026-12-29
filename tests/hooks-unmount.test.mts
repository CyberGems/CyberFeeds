import assert from 'node:assert/strict'
import { test } from 'node:test'
import './helpers/dom.mts'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { useConfirm } from '../src/renderer/src/hooks/useConfirm.tsx'
import { useAlert } from '../src/renderer/src/hooks/useAlert.tsx'

test('a pending confirm resolves as cancel when its panel unmounts', async () => {
  let confirmFn: ((options: { title: string; message: string }) => Promise<boolean>) | null = null
  function Panel(): React.JSX.Element {
    const { confirm } = useConfirm()
    confirmFn = confirm
    return React.createElement('div', null, 'panel')
  }

  const root = createRoot(document.getElementById('root')!)
  await act(async () => {
    root.render(React.createElement(Panel))
  })

  let result: boolean | null = null
  await act(async () => {
    void confirmFn!({ title: 'T', message: 'M' }).then((value: boolean) => {
      result = value
    })
  })
  assert.equal(result, null)

  await act(async () => {
    root.unmount()
  })
  await act(async () => {
    await Promise.resolve()
  })
  assert.equal(result, false)
})

test('a pending alert resolves when its panel unmounts', async () => {
  let alertFn: ((options: { title: string; message: string }) => Promise<void>) | null = null
  function Panel(): React.JSX.Element {
    const { alert } = useAlert()
    alertFn = alert
    return React.createElement('div', null, 'panel')
  }

  const root = createRoot(document.getElementById('root')!)
  await act(async () => {
    root.render(React.createElement(Panel))
  })

  let done = false
  await act(async () => {
    void alertFn!({ title: 'T', message: 'M' }).then(() => {
      done = true
    })
  })
  assert.equal(done, false)

  await act(async () => {
    root.unmount()
  })
  await act(async () => {
    await Promise.resolve()
  })
  assert.equal(done, true)
})

test('a second confirm call without texts keeps defined labels', async () => {
  let confirmFn: ((options: Record<string, unknown>) => Promise<boolean>) | null = null
  let latest: { confirmText?: string; cancelText?: string } = {}
  function Panel(): React.JSX.Element {
    const { confirm, confirmState, handleCancel } = useConfirm()
    confirmFn = confirm as (options: Record<string, unknown>) => Promise<boolean>
    latest = { confirmText: confirmState.confirmText, cancelText: confirmState.cancelText }
    return React.createElement(
      'div',
      null,
      React.createElement('button', { id: 'cancel', onClick: handleCancel }, 'cancel')
    )
  }

  const root = createRoot(document.getElementById('root')!)
  await act(async () => {
    root.render(React.createElement(Panel))
  })
  await act(async () => {
    void confirmFn!({ title: 'A', message: 'M', confirmText: 'Sí', cancelText: 'No' })
  })
  await act(async () => {
    document.getElementById('cancel')!.click()
  })
  await act(async () => {
    void confirmFn!({ title: 'B', message: 'M' })
  })
  assert.equal(latest.confirmText, 'Sí')
  assert.equal(latest.cancelText, 'No')

  await act(async () => {
    document.getElementById('cancel')!.click()
  })
  await act(async () => {
    root.unmount()
  })
})
