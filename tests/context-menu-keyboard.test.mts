import assert from 'node:assert/strict'
import { test } from 'node:test'
import './helpers/dom.mts'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { useContextMenuKeyboard } from '../src/renderer/src/hooks/useContextMenuKeyboard.ts'

function Menu({
  onAction,
  onClose
}: {
  onAction?: (name: string) => void
  onClose?: () => void
}): React.JSX.Element {
  const ref = React.useRef<HTMLDivElement>(null)
  useContextMenuKeyboard({ isOpen: true, containerRef: ref, onClose: onClose ?? (() => {}) })
  return React.createElement(
    'div',
    { ref, id: 'menu' },
    React.createElement(
      'div',
      { className: 'ctx-item', onClick: () => onAction?.('first') },
      'First'
    ),
    React.createElement(
      'div',
      { className: 'ctx-item', onClick: () => onAction?.('second') },
      'Second'
    )
  )
}

function press(target: EventTarget, key: string): void {
  const event = new window.Event('keydown', { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'key', { value: key })
  target.dispatchEvent(event)
}

async function mount(element: React.ReactElement): Promise<ReturnType<typeof createRoot>> {
  const root = createRoot(document.getElementById('root')!)
  await act(async () => {
    root.render(element)
  })
  return root
}

test('the hook assigns menuitem roles and focuses the first item', async () => {
  const root = await mount(React.createElement(Menu))

  const items = document.querySelectorAll('.ctx-item')
  assert.equal(items.length, 2)
  for (const item of items) {
    assert.equal(item.getAttribute('role'), 'menuitem')
    assert.equal(item.getAttribute('tabindex'), '-1')
  }
  assert.equal(document.activeElement?.textContent, 'First')

  await act(async () => {
    root.unmount()
  })
})

test('arrows move focus, Enter activates and Escape closes', async () => {
  const actions: string[] = []
  let closed = 0
  const root = await mount(
    React.createElement(Menu, {
      onAction: (name: string) => actions.push(name),
      onClose: () => closed++
    })
  )
  const menu = document.getElementById('menu')!

  await act(async () => press(menu, 'ArrowDown'))
  assert.equal(document.activeElement?.textContent, 'Second')
  await act(async () => press(menu, 'ArrowDown'))
  assert.equal(document.activeElement?.textContent, 'First')
  await act(async () => press(menu, 'ArrowUp'))
  assert.equal(document.activeElement?.textContent, 'Second')

  await act(async () => press(menu, 'Enter'))
  assert.deepEqual(actions, ['second'])

  await act(async () => press(menu, 'Escape'))
  assert.equal(closed, 1)

  await act(async () => {
    root.unmount()
  })
})

test('closing the menu returns focus to the opener', async () => {
  const opener = document.createElement('button')
  opener.id = 'opener'
  document.body.appendChild(opener)
  opener.focus()

  function StatefulMenu(): React.JSX.Element | null {
    const [open, setOpen] = React.useState(true)
    const ref = React.useRef<HTMLDivElement>(null)
    useContextMenuKeyboard({ isOpen: open, containerRef: ref, onClose: () => setOpen(false) })
    if (!open) return null
    return React.createElement(
      'div',
      { ref, id: 'menu-stateful' },
      React.createElement('div', { className: 'ctx-item' }, 'Only')
    )
  }

  const root = await mount(React.createElement(StatefulMenu))
  await act(async () => press(document.getElementById('menu-stateful')!, 'Escape'))

  assert.equal(document.getElementById('menu-stateful'), null)
  assert.equal(document.activeElement?.id, 'opener')
  opener.remove()
  await act(async () => {
    root.unmount()
  })
})
