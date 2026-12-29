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

test('ToastHost pauses auto-dismiss while hovered and resumes on leave', async (t) => {
  useToastsStore.setState({ toasts: [] })
  await act(async () => {
    root.render(React.createElement(ToastHost))
  })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  await act(async () => {
    useToastsStore.getState().show({ title: 'Long message', variant: 'info' })
  })
  const toast = document.querySelector('.toast')!
  assert.ok(toast)

  await act(async () => {
    toast.dispatchEvent(new window.Event('mouseover', { bubbles: true }))
  })
  await act(async () => {
    t.mock.timers.tick(7000)
  })
  assert.ok(document.querySelector('.toast'), 'hovered toast must stay visible')

  await act(async () => {
    toast.dispatchEvent(new window.Event('mouseout', { bubbles: true }))
  })
  await act(async () => {
    t.mock.timers.tick(6000)
  })
  assert.equal(document.querySelector('.toast'), null)
  t.mock.timers.reset()
})
