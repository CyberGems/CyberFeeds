import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import './helpers/dom.mts'
import React, { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  moveGridRadioFocus,
  moveRadioGroupFocus,
  nextGridCellKey,
  nextRadioIndex,
  radioTabIndex
} from '../src/renderer/src/lib/keyboard-nav.ts'
import { parseNumericInput } from '../src/renderer/src/lib/numeric-input.ts'
import {
  PEEK_IDLE_MS,
  PEEK_RELEASE_MS,
  createAppearancePeek,
  sliderPeekHandlers
} from '../src/renderer/src/lib/slider-peek.ts'
import { NumberField, ToggleRow } from '../src/renderer/src/components/settings/shared.tsx'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const readSource = (rel: string): string => fs.readFileSync(path.join(repoRoot, rel), 'utf8')

async function press(target: EventTarget, key: string, altKey = false): Promise<Event> {
  const event = new window.Event('keydown', { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'key', { value: key })
  Object.defineProperty(event, 'altKey', { value: altKey })
  await act(async () => {
    target.dispatchEvent(event)
  })
  return event
}

function setInputValue(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set
  assert.ok(setter, 'native value setter exists')
  setter.call(input, value)
  input.dispatchEvent(new window.Event('input', { bubbles: true }))
}

async function mount(element: React.ReactElement): Promise<{
  root: ReturnType<typeof createRoot>
  unmount: () => Promise<void>
}> {
  const container = document.createElement('div')
  document.getElementById('root')!.appendChild(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(element)
  })
  return {
    root,
    unmount: async () => {
      await act(async () => {
        root.unmount()
      })
      container.remove()
    }
  }
}

test('nextRadioIndex wraps arrows and pins Home/End', () => {
  assert.equal(nextRadioIndex('ArrowRight', 0, 3), 1)
  assert.equal(nextRadioIndex('ArrowDown', 2, 3), 0)
  assert.equal(nextRadioIndex('ArrowLeft', 0, 3), 2)
  assert.equal(nextRadioIndex('ArrowUp', 2, 3), 1)
  assert.equal(nextRadioIndex('Home', 2, 3), 0)
  assert.equal(nextRadioIndex('End', 0, 3), 2)
  assert.equal(nextRadioIndex('Enter', 1, 3), null)
  assert.equal(nextRadioIndex('ArrowRight', 0, 0), null)
  assert.equal(nextRadioIndex('ArrowRight', 5, 3), null)
})

test('radioTabIndex keeps a single Tab stop', () => {
  assert.equal(radioTabIndex(true, false), 0)
  assert.equal(radioTabIndex(false, true), 0)
  assert.equal(radioTabIndex(false, false), -1)
})

test('radio group arrow keys move focus, activate and leave Tab alone', async (t) => {
  function RadioGroup(): React.JSX.Element {
    const [value, setValue] = useState('dark')
    const items: string[] = JSON.parse(readSource('src/shared/themes.json')).themes
    return React.createElement(
      'div',
      {
        role: 'radiogroup',
        'aria-label': 'Theme',
        onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => moveRadioGroupFocus(e)
      },
      items.map((id, index) =>
        React.createElement('button', {
          key: id,
          type: 'button',
          role: 'radio',
          'data-id': id,
          'aria-checked': value === id,
          tabIndex: radioTabIndex(value === id, !items.includes(value) && index === 0),
          onClick: () => setValue(id)
        })
      )
    )
  }

  const { unmount } = await mount(React.createElement(RadioGroup))
  t.after(async () => unmount())
  const group = document.querySelector('[role="radiogroup"]') as HTMLElement
  const radios = Array.from(group.querySelectorAll('[role="radio"]')) as HTMLButtonElement[]

  assert.deepEqual(
    radios.map((r) => r.getAttribute('tabindex')),
    ['0', '-1', '-1']
  )

  const arrowRight = await press(radios[0], 'ArrowRight')
  assert.equal(arrowRight.defaultPrevented, true)
  assert.equal(document.activeElement, radios[1])
  assert.equal(radios[1].getAttribute('aria-checked'), 'true')
  assert.deepEqual(
    radios.map((r) => r.getAttribute('tabindex')),
    ['-1', '0', '-1']
  )

  await press(radios[1], 'ArrowUp')
  assert.equal(document.activeElement, radios[0])
  // Tab is never intercepted by the radio handler.
  const tabEvent = await press(radios[0], 'Tab')
  assert.equal(tabEvent.defaultPrevented, false)
  // Modified arrows belong to other shortcuts.
  const altArrow = await press(radios[0], 'ArrowRight', true)
  assert.equal(altArrow.defaultPrevented, false)
})

test('radio handler skips disabled options at the wrap boundary', async (t) => {
  function Group(): React.JSX.Element {
    const [value, setValue] = useState('b')
    return React.createElement(
      'div',
      {
        role: 'radiogroup',
        onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => moveRadioGroupFocus(e)
      },
      [
        { id: 'a', disabled: false },
        { id: 'b', disabled: false },
        { id: 'c', disabled: true }
      ].map((item) =>
        React.createElement('button', {
          key: item.id,
          type: 'button',
          role: 'radio',
          disabled: item.disabled,
          'aria-checked': value === item.id,
          tabIndex: radioTabIndex(value === item.id, false),
          onClick: () => setValue(item.id)
        })
      )
    )
  }
  const { unmount } = await mount(React.createElement(Group))
  t.after(async () => unmount())
  const radios = Array.from(document.querySelectorAll('[role="radio"]')) as HTMLButtonElement[]
  await press(radios[1], 'ArrowRight')
  assert.equal(document.activeElement, radios[0], 'wrap skips disabled last option')
  assert.equal(radios[0].getAttribute('aria-checked'), 'true')
})

const POSITION_CELLS = [
  'top-left',
  'top-center',
  'top-right',
  null,
  null,
  null,
  'bottom-left',
  'bottom-center',
  'bottom-right'
]

test('nextGridCellKey navigates spatially over the 3x3 monitor skipping spacers', () => {
  assert.equal(nextGridCellKey('ArrowDown', 'top-left', POSITION_CELLS, 3), 'bottom-left')
  assert.equal(nextGridCellKey('ArrowUp', 'bottom-left', POSITION_CELLS, 3), 'top-left')
  assert.equal(nextGridCellKey('ArrowDown', 'bottom-left', POSITION_CELLS, 3), 'top-left')
  assert.equal(nextGridCellKey('ArrowUp', 'top-right', POSITION_CELLS, 3), 'bottom-right')
  assert.equal(nextGridCellKey('ArrowRight', 'top-left', POSITION_CELLS, 3), 'top-center')
  assert.equal(nextGridCellKey('ArrowLeft', 'top-left', POSITION_CELLS, 3), 'top-right')
  assert.equal(nextGridCellKey('Home', 'bottom-right', POSITION_CELLS, 3), 'top-left')
  assert.equal(nextGridCellKey('End', 'top-left', POSITION_CELLS, 3), 'bottom-right')
  assert.equal(nextGridCellKey('PageDown', 'top-left', POSITION_CELLS, 3), null)
})

test('moveGridRadioFocus focuses and activates the target position cell', async (t) => {
  function Grid(): React.JSX.Element {
    const [pos, setPos] = useState('top-left')
    return React.createElement(
      'div',
      {
        role: 'radiogroup',
        onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => moveGridRadioFocus(e, POSITION_CELLS, 3)
      },
      POSITION_CELLS.map((id, idx) =>
        id
          ? React.createElement('button', {
              key: id,
              type: 'button',
              role: 'radio',
              'data-grid-key': id,
              'aria-checked': pos === id,
              tabIndex: radioTabIndex(pos === id, !POSITION_CELLS.includes(pos) && idx === 0),
              onClick: () => setPos(id)
            })
          : React.createElement('div', { key: `spacer-${idx}` })
      )
    )
  }
  const { unmount } = await mount(React.createElement(Grid))
  t.after(async () => unmount())
  const radios = Array.from(document.querySelectorAll('[role="radio"]')) as HTMLButtonElement[]
  assert.equal(radios.length, 6)

  await press(radios[0], 'ArrowDown')
  assert.equal(document.activeElement, radios[3], 'ArrowDown from top-left lands on bottom-left')
  assert.equal(radios[3].getAttribute('data-grid-key'), 'bottom-left')
  assert.equal(radios[3].getAttribute('aria-checked'), 'true')
  assert.equal(radios[0].getAttribute('tabindex'), '-1')
  assert.equal(radios[3].getAttribute('tabindex'), '0')

  await press(radios[3], 'ArrowUp')
  assert.equal(document.activeElement, radios[0])
})

test('parseNumericInput enforces bounds and integer rules without clamping', () => {
  const rules = { min: 1, max: 50, integer: true }
  assert.equal(parseNumericInput('', rules), null)
  assert.equal(parseNumericInput('   ', rules), null)
  assert.equal(parseNumericInput('abc', rules), null)
  assert.equal(parseNumericInput('0', rules), null)
  assert.equal(parseNumericInput('-3', rules), null)
  assert.equal(parseNumericInput('51', rules), null)
  assert.equal(parseNumericInput('500', rules), null)
  assert.equal(parseNumericInput('2.5', rules), null)
  assert.equal(parseNumericInput('1', rules), 1)
  assert.equal(parseNumericInput('50', rules), 50)
  assert.equal(parseNumericInput('0.5', { min: 0.5, max: 60 }), 0.5)
})

test('NumberField keeps invalid drafts inline, blocks commits and reverts on blur', async (t) => {
  const commits: number[] = []
  function Harness(): React.JSX.Element {
    const [value, setValue] = useState(3)
    return React.createElement(NumberField, {
      id: 'settings-max-backups',
      label: 'Max backups to keep',
      value,
      min: 1,
      max: 50,
      integer: true,
      errorMessage: 'Enter a valid number.',
      onCommit: (next: number) => {
        commits.push(next)
        setValue(next)
      }
    })
  }

  const { unmount } = await mount(React.createElement(Harness))
  t.after(async () => unmount())
  const input = document.getElementById('settings-max-backups') as HTMLInputElement
  const label = document.querySelector('label[for="settings-max-backups"]') as HTMLLabelElement
  assert.ok(label, 'label is associated via htmlFor')
  assert.equal(input.getAttribute('type'), 'number')

  const focusInput = async (): Promise<void> => {
    await act(async () => {
      input.focus()
      input.dispatchEvent(new window.Event('focusin', { bubbles: true }))
    })
  }
  const type = async (text: string): Promise<void> => {
    await act(async () => {
      setInputValue(input, text)
    })
  }
  const blurInput = async (): Promise<void> => {
    await act(async () => {
      input.blur()
      input.dispatchEvent(new window.Event('focusout', { bubbles: true }))
    })
  }

  await focusInput()
  assert.equal(input.value, '3')

  await type('')
  assert.equal(input.value, '', 'empty draft stays on screen instead of snapping to 3')
  assert.equal(input.getAttribute('aria-invalid'), 'true')
  assert.equal(document.querySelector('[role="alert"]')?.textContent, 'Enter a valid number.')
  assert.deepEqual(commits, [], 'empty draft is never committed')

  await type('500')
  assert.equal(input.value, '500')
  assert.equal(input.getAttribute('aria-invalid'), 'true')
  assert.deepEqual(commits, [], 'value above max 50 is rejected instead of silently saved')

  await blurInput()
  assert.equal(input.value, '3', 'blur restores the last valid committed value')
  assert.equal(input.getAttribute('aria-invalid'), null)
  assert.equal(document.querySelector('[role="alert"]'), null)

  await focusInput()
  await type('12')
  assert.deepEqual(commits, [12])
  assert.equal(input.value, '12')
  assert.equal(input.getAttribute('aria-invalid'), null)
  await blurInput()
  assert.equal(input.value, '12')
})

test('ToggleRow avoids label-wrapping-button and trailing buttons do not toggle', async (t) => {
  let toggles = 0
  let trailingClicks = 0
  const { unmount } = await mount(
    React.createElement(ToggleRow, {
      id: 'settings-toggle-minimize',
      checked: true,
      onChange: () => {
        toggles += 1
      },
      label: 'Minimize to tray',
      hint: 'Keeps running in the tray',
      trailing: React.createElement(
        'button',
        {
          type: 'button',
          id: 'trailing-btn',
          onClick: () => {
            trailingClicks += 1
          }
        },
        'Reset'
      )
    })
  )
  t.after(async () => unmount())

  const row = document.querySelector('.toggle.toggle-row') as HTMLElement
  assert.ok(row)
  assert.equal(row.tagName, 'DIV', 'wrapper is a div, not a label')
  assert.equal(row.querySelectorAll('label label').length, 0)
  assert.equal(row.querySelectorAll('label').length, 1, 'only the single text label is a label')

  const button = row.querySelector('button[role="switch"]') as HTMLButtonElement
  const label = row.querySelector('label') as HTMLLabelElement
  assert.equal(button.id, 'settings-toggle-minimize')
  assert.equal(label.getAttribute('for'), button.id)
  assert.equal(label.textContent, 'Minimize to tray')
  assert.ok(button.getAttribute('aria-describedby'), 'switch describes itself with the hint')
  assert.equal(
    document.getElementById(button.getAttribute('aria-describedby')!)?.textContent,
    'Keeps running in the tray'
  )

  await act(async () => {
    ;(document.getElementById('trailing-btn') as HTMLButtonElement).click()
  })
  assert.equal(trailingClicks, 1)
  assert.equal(toggles, 0, 'clicking trailing button does not flip the switch')

  await act(async () => {
    button.click()
  })
  assert.equal(toggles, 1)
})

test('sliderPeekHandlers keeps the backdrop hidden through a pointer drag past the idle window', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const overlay = document.createElement('div')
    overlay.className = 'panel-overlay'
    const slider = document.createElement('input')
    slider.type = 'range'
    overlay.appendChild(slider)
    document.body.appendChild(overlay)
    const peek = createAppearancePeek()
    const handlers = sliderPeekHandlers(peek)

    handlers.onPointerDown?.({
      currentTarget: slider,
      pointerType: 'mouse',
      button: 0,
      pointerId: 1
    } as React.PointerEvent<HTMLInputElement>)
    assert.equal(overlay.classList.contains('is-peeking'), true)
    t.mock.timers.tick(PEEK_IDLE_MS + 1000)
    assert.equal(
      overlay.classList.contains('is-peeking'),
      true,
      'pointer hold must not expire while the button is still down'
    )

    window.dispatchEvent(new window.Event('pointerup'))
    t.mock.timers.tick(PEEK_RELEASE_MS - 1)
    assert.equal(overlay.classList.contains('is-peeking'), true)
    t.mock.timers.tick(1)
    assert.equal(overlay.classList.contains('is-peeking'), false)

    handlers.onPointerDown?.({
      currentTarget: slider,
      pointerType: 'mouse',
      button: 0,
      pointerId: 2
    } as React.PointerEvent<HTMLInputElement>)
    window.dispatchEvent(new window.Event('pointercancel'))
    assert.equal(overlay.classList.contains('is-peeking'), false, 'cancel restores immediately')

    overlay.remove()
    peek.dispose()
  } finally {
    t.mock.timers.reset()
  }
})

test('sliderPeekHandlers activates peeking on range keys, ignores Tab and cleans on blur', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const overlay = document.createElement('div')
    overlay.className = 'panel-overlay'
    const slider = document.createElement('input')
    slider.type = 'range'
    overlay.appendChild(slider)
    document.body.appendChild(overlay)
    const peek = createAppearancePeek()
    const handlers = sliderPeekHandlers(peek)

    handlers.onKeyDown?.({
      key: 'ArrowRight',
      currentTarget: slider
    } as React.KeyboardEvent<HTMLInputElement>)
    assert.equal(overlay.classList.contains('is-peeking'), true)
    assert.equal(slider.classList.contains('is-peeking'), false)
    t.mock.timers.tick(PEEK_IDLE_MS)
    assert.equal(overlay.classList.contains('is-peeking'), false)

    handlers.onKeyDown?.({
      key: 'Tab',
      currentTarget: slider
    } as React.KeyboardEvent<HTMLInputElement>)
    assert.equal(overlay.classList.contains('is-peeking'), false, 'Tab does not start peeking')

    handlers.onKeyDown?.({
      key: 'ArrowLeft',
      currentTarget: slider
    } as React.KeyboardEvent<HTMLInputElement>)
    handlers.onBlur?.({ currentTarget: slider } as React.FocusEvent<HTMLInputElement>)
    assert.equal(overlay.classList.contains('is-peeking'), false)

    handlers.onPointerDown?.({
      currentTarget: slider,
      pointerType: 'mouse',
      button: 0,
      pointerId: 3
    } as React.PointerEvent<HTMLInputElement>)
    window.dispatchEvent(new window.Event('blur'))
    assert.equal(overlay.classList.contains('is-peeking'), false, 'window blur drops a held peek')

    overlay.remove()
    peek.dispose()
  } finally {
    t.mock.timers.reset()
  }
})

test('settings panel keeps localized error fallbacks, real package version and sticky intro search rules', () => {
  const panel = readSource('src/renderer/src/components/SettingsPanel.tsx')
  const localeCodes: string[] = JSON.parse(readSource('src/shared/languages.json')).languages.map(
    (language: { code: string }) => language.code
  )

  assert.ok(!panel.includes('Unknown error'), 'no hardcoded English Unknown error fallback')
  assert.ok(!panel.includes('1.20.0'), 'obsolete 1.20.0 version fallback removed')
  assert.equal(panel.split('t.settings.unknownError').length - 1, 3)
  assert.ok(panel.includes('import { version as packageVersion } from'))
  assert.ok(panel.includes('useState(packageVersion)'))
  assert.ok(panel.includes('[data-settings-empty], [data-settings-intro]'))
  assert.ok(panel.includes("child.hasAttribute('data-settings-intro')"))

  for (const code of localeCodes) {
    const catalog = JSON.parse(readSource(`src/shared/locales/${code}.json`))
    const value = catalog.settings?.unknownError
    assert.ok(typeof value === 'string' && value.trim().length > 0, `${code} has unknownError`)
    if (code !== 'en') assert.notEqual(value, 'Unknown error', `${code} translates unknownError`)
  }
})

test('settings tabs and shared primitives use div toggle rows and no layout inline styles', () => {
  const files = [
    'src/renderer/src/components/settings/AppearanceSettingsTab.tsx',
    'src/renderer/src/components/settings/GeneralSettingsTab.tsx',
    'src/renderer/src/components/settings/NotificationsSettingsTab.tsx',
    'src/renderer/src/components/settings/BackupMaintenanceSettingsTab.tsx',
    'src/renderer/src/components/settings/FiltersSettingsTab.tsx',
    'src/renderer/src/components/settings/KeyboardSettingsTab.tsx',
    'src/renderer/src/components/settings/shared.tsx'
  ]
  let inlineStyleCount = 0
  for (const file of files) {
    const source = readSource(file)
    inlineStyleCount += source.split('style={{').length - 1
    assert.ok(
      !source.includes('<label className="toggle'),
      `${file} has no <label class="toggle"> wrapper`
    )
    assert.ok(!source.includes('margin:'), `${file} has no inline margin styles`)
    assert.ok(!source.includes("'0 0 0 46px'"), `${file} has no misaligned 46px hint margin`)
  }
  // Only dynamic CSS custom properties (accent/preview/tint swatches) remain.
  assert.ok(
    inlineStyleCount <= 5,
    `expected <=5 dynamic inline style props, found ${inlineStyleCount}`
  )

  const appearance = readSource('src/renderer/src/components/settings/AppearanceSettingsTab.tsx')
  assert.equal(appearance.split('moveRadioGroupFocus(e)').length - 1, 2)
  assert.equal(
    appearance.split('{...peekHandlers}').length - 1,
    5,
    'all five sliders peek, including accent intensity and reader'
  )

  const notifications = readSource(
    'src/renderer/src/components/settings/NotificationsSettingsTab.tsx'
  )
  assert.ok(notifications.includes('role="radiogroup"'))
  assert.ok(notifications.includes('moveGridRadioFocus(e, POSITION_GRID_KEYS, 3)'))

  const css = readSource('src/renderer/src/styles/global.css')
  assert.ok(css.includes('color: var(--on-accent);\n  background: var(--accent);'))
  assert.ok(!css.includes("[data-theme='light'] .settings-preview-btn,"))
})
