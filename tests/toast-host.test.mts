import assert from 'node:assert/strict'
import { test } from 'node:test'
import './helpers/dom.mts'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import ToastHost from '../src/renderer/src/components/ToastHost.tsx'
import { useToastsStore } from '../src/renderer/src/store/toasts.store.ts'

const root = createRoot(document.getElementById('root')!)

test('ToastHost renders queued toasts and dismisses them', async () => {
  useToastsStore.setState({ toasts: [] })
  await act(async () => {
    root.render(React.createElement(ToastHost))
  })
  assert.equal(document.querySelector('.toast'), null)

  await act(async () => {
    useToastsStore.getState().show({ title: 'Could not save', variant: 'error' })
  })

  const toast = document.querySelector('.toast')!
  assert.equal(toast.getAttribute('role'), 'alert')
  assert.equal(toast.querySelector('.toast-title')?.textContent, 'Could not save')

  await act(async () => {
    toast.querySelector<HTMLButtonElement>('.toast-close')!.click()
  })
  assert.equal(document.querySelector('.toast'), null)
  assert.equal(useToastsStore.getState().toasts.length, 0)
})

test('ToastHost uses the status role for non-error toasts', async () => {
  useToastsStore.setState({ toasts: [] })
  await act(async () => {
    root.render(React.createElement(ToastHost))
  })
  await act(async () => {
    useToastsStore.getState().show({ title: 'Saved', variant: 'success' })
  })
  assert.equal(document.querySelector('.toast')!.getAttribute('role'), 'status')
})
