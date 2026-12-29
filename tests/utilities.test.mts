import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import './helpers/dom.mts'
import {
  nextGridCellKey,
  nextRadioIndex,
  onActivate,
  radioTabIndex
} from '../src/renderer/src/lib/keyboard-nav.ts'
import { FEED_EXAMPLES } from '../src/renderer/src/lib/feedExamples.ts'

if (!('HTMLInputElement' in globalThis)) {
  ;(globalThis as unknown as Record<string, unknown>).HTMLInputElement = window.HTMLInputElement
}
if (!('HTMLTextAreaElement' in globalThis)) {
  ;(globalThis as unknown as Record<string, unknown>).HTMLTextAreaElement =
    window.HTMLTextAreaElement
}
if (!('InputEvent' in globalThis)) {
  class InputEventStub extends window.Event {
    inputType: string
    constructor(type: string, init?: { bubbles?: boolean; inputType?: string }) {
      super(type, init)
      this.inputType = init?.inputType ?? ''
    }
  }
  ;(globalThis as unknown as Record<string, unknown>).InputEvent = InputEventStub
}

const { getFieldHistory, recordFieldEdit, restoreFieldEdit } =
  await import('../src/renderer/src/lib/text-edit-history.ts')

test('text-edit-history records edits, restores undo/redo and clears redo on new typing', () => {
  const input = document.createElement('input')
  recordFieldEdit(input, '')
  input.value = 'a'
  recordFieldEdit(input, 'insertText')
  input.value = 'ab'
  recordFieldEdit(input, 'insertText')
  assert.deepEqual(getFieldHistory(input).undo, ['', 'a'])

  const seen: string[] = []
  input.addEventListener('input', (event) => {
    seen.push((event as Event & { inputType?: string }).inputType ?? '')
  })

  restoreFieldEdit(input, 'undo')
  assert.equal(input.value, 'a')
  restoreFieldEdit(input, 'undo')
  assert.equal(input.value, '')
  assert.deepEqual(getFieldHistory(input).redo, ['ab', 'a'])
  assert.deepEqual(seen, ['historyUndo', 'historyUndo'])

  restoreFieldEdit(input, 'redo')
  assert.equal(input.value, 'a')
  assert.equal(getFieldHistory(input).redo.length, 1)

  input.value = 'new'
  recordFieldEdit(input, 'insertText')
  assert.equal(getFieldHistory(input).redo.length, 0)
})

test('grid navigation skips spacers, wraps rows and handles Home/End', () => {
  const cells = ['a', null, 'b', 'c', null, 'd']
  assert.equal(nextGridCellKey('ArrowRight', 'a', cells, 3), 'b')
  assert.equal(nextGridCellKey('ArrowDown', 'b', cells, 3), 'd')
  assert.equal(nextGridCellKey('ArrowUp', 'a', cells, 3), 'c')
  assert.equal(nextGridCellKey('ArrowLeft', 'c', cells, 3), 'd')
  assert.equal(nextGridCellKey('ArrowLeft', 'd', cells, 3), 'c')
  assert.equal(nextGridCellKey('Home', 'd', cells, 3), 'a')
  assert.equal(nextGridCellKey('End', 'a', cells, 3), 'd')
  assert.equal(nextGridCellKey('ArrowRight', 'unknown', cells, 3), null)
  assert.equal(nextGridCellKey('ArrowDown', 'a', cells, 0), null)
})

test('radio helpers and onActivate ignore nested targets and unrelated keys', () => {
  assert.equal(nextRadioIndex('ArrowRight', 1, 3), 2)
  assert.equal(nextRadioIndex('ArrowLeft', 0, 3), 2)
  assert.equal(radioTabIndex(true, false), 0)
  assert.equal(radioTabIndex(false, false), -1)

  let activations = 0
  const target = {} as HTMLElement
  const makeEvent = (
    key: string,
    eventTarget: unknown,
    currentTarget: unknown
  ): {
    key: string
    target: unknown
    currentTarget: unknown
    preventDefault: () => void
    readonly prevented: boolean
  } => {
    let prevented = false
    return {
      key,
      target: eventTarget,
      currentTarget,
      preventDefault: () => {
        prevented = true
      },
      get prevented() {
        return prevented
      }
    }
  }
  const enter = makeEvent('Enter', target, target)
  onActivate(enter as unknown as React.KeyboardEvent, () => activations++)
  assert.equal(activations, 1)
  assert.equal(enter.prevented, true)

  const nested = makeEvent(' ', {}, target)
  onActivate(nested as unknown as React.KeyboardEvent, () => activations++)
  assert.equal(activations, 1)

  const otherKey = makeEvent('Escape', target, target)
  onActivate(otherKey as unknown as React.KeyboardEvent, () => activations++)
  assert.equal(activations, 1)
})

test('feed examples have unique valid https URLs and localized labels in every language', () => {
  const ids = new Set<string>()
  const urls = new Set<string>()
  const catalogFile = (code: string): string =>
    new URL(`../src/shared/locales/${code}.json`, import.meta.url).pathname
  const languages = JSON.parse(
    fs.readFileSync(new URL('../src/shared/languages.json', import.meta.url), 'utf8')
  ).languages as Array<{ code: string }>

  for (const example of FEED_EXAMPLES) {
    assert.ok(!ids.has(example.id), `duplicate id ${example.id}`)
    assert.ok(!urls.has(example.url), `duplicate url ${example.url}`)
    ids.add(example.id)
    urls.add(example.url)
    const url = new URL(example.url)
    assert.equal(url.protocol, 'https:')
    assert.ok(url.hostname.length > 0)

    for (const language of languages) {
      const file = catalogFile(language.code).replace(/^\/([A-Za-z]:)/, '$1')
      const catalog = JSON.parse(fs.readFileSync(file, 'utf8'))
      assert.ok(
        typeof catalog.addFeed.examples[example.labelKey] === 'string' &&
          catalog.addFeed.examples[example.labelKey].trim(),
        `${language.code} missing example label ${example.labelKey}`
      )
      assert.ok(
        typeof catalog.addFeed.exampleCategories[example.category] === 'string' &&
          catalog.addFeed.exampleCategories[example.category].trim(),
        `${language.code} missing example category ${example.category}`
      )
    }
  }
})

test('the theme registry exposes a valid default and at least the three themes', () => {
  const registry = JSON.parse(
    fs.readFileSync(new URL('../src/shared/themes.json', import.meta.url), 'utf8')
  ) as { defaultTheme: string; themes: string[] }
  assert.ok(registry.themes.length >= 3)
  assert.equal(new Set(registry.themes).size, registry.themes.length)
  assert.ok(registry.themes.includes(registry.defaultTheme))
})
