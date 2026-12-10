import assert from 'node:assert/strict'
import { test } from 'node:test'
import './helpers/dom.mts'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import Toggle from '../src/renderer/src/components/Toggle.tsx'

const root = createRoot(document.getElementById('root')!)

test('Toggle renders a labelled switch and reports clicks', async () => {
  const changes: boolean[] = []
  await act(async () => {
    root.render(
      React.createElement(Toggle, {
        checked: false,
        onChange: (next: boolean) => changes.push(next),
        label: 'Autoplay'
      })
    )
  })

  const button = document.querySelector('button')!
  assert.equal(button.getAttribute('role'), 'switch')
  assert.equal(button.getAttribute('aria-checked'), 'false')
  assert.equal(button.getAttribute('aria-label'), 'Autoplay')
  assert.equal(button.className, 'toggle-track')

  await act(async () => {
    button.click()
  })
  assert.deepEqual(changes, [true])
})
