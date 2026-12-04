#!/usr/bin/env node
/**
 * Tests for the pure helpers behind i18n:check.
 *
 * The guard exports typographyProblems, so these assertions reach the rules
 * without running every check.
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import { typographyProblems, INLINE_LANGUAGE_MAP_RE } from '../scripts/check-i18n.mjs'

/** `entries` becomes the flat Map the guard builds before calling the rules. */
const flat = (entries) => new Map(entries)
const typography = (locale, entries) => typographyProblems(locale, flat(entries))

test('typography flags an Italian particle separated from its word by a space', () => {
  const found = typography('it', [
    ['startup', "All' avvio"],
    ['instances', "aprire un' altra finestra"],
    ['filter', "Filtra l' elenco"]
  ])
  assert.equal(found.length, 3)
  assert.ok(found.every((item) => item.rule === 'space after an apostrophe'))
})

test('typography accepts Italian elision written without a space', () => {
  assert.deepEqual(
    typography('it', [
      ['a', "All'avvio"],
      ['b', "un'altra finestra"]
    ]),
    []
  )
})

test('typography accepts the apocope in "un po\'" even before a word', () => {
  // po' is a truncated "poco", not an elision, so the space is correct.
  assert.deepEqual(typography('it', [['a', "potrebbe volerci un po' e mostrare"]]), [])
})

test('typography flags "e\'" used as a substitute for è', () => {
  const found = typography('it', [
    ['a', "La cronologia e' vuota."],
    ['b', "E' andato a buon fine"]
  ])
  assert.equal(found.length, 2)
  assert.ok(found.every((item) => item.rule === 'ASCII "e\'" for "è"'))
})

test('typography accepts correctly accented Italian vowels', () => {
  assert.deepEqual(
    typography('it', [
      ['a', 'La cronologia è vuota.'],
      ['b', 'È andato a buon fine']
    ]),
    []
  )
})

test('typography flags the corrupted sort labels in every language', () => {
  for (const locale of ['en', 'es', 'de', 'fr', 'it', 'pt']) {
    const found = typography(locale, [
      ['sidebar.quickAccessSortName', 'Arzyz'],
      ['quickAccessSortNameDescending', 'ZILOGA']
    ])
    assert.equal(found.length, 2, `${locale} should flag both`)
    assert.ok(found.every((item) => item.rule === 'corrupted sort label'))
  }
})

test('typography accepts the A-Z / Z-A sort labels in every language', () => {
  for (const locale of ['en', 'es', 'de', 'fr', 'it', 'pt']) {
    assert.deepEqual(
      typography(locale, [
        ['sidebar.quickAccessSortName', 'A–Z'],
        ['sidebar.quickAccessSortNameDescending', 'Z–A']
      ]),
      [],
      `${locale} should accept the labels`
    )
  }
})

test('typography reports an ASCII hyphen in a sort label as its own defect', () => {
  const found = typography('en', [
    ['sidebar.quickAccessSortName', 'A-Z'],
    ['quickAccessSortNameDescending', 'Z-A']
  ])
  assert.equal(found.length, 2)
  assert.ok(found.every((item) => item.rule === 'ASCII hyphen in a sort label'))
  assert.match(found[0].hint, /en dash/)
})

test('typography does not apply Italian rules to other languages', () => {
  assert.deepEqual(typography('fr', [['a', "l' autre"]]), [])
  assert.deepEqual(typography('pt', [['a', "d' água"]]), [])
})

test('typography ignores non-string values instead of throwing', () => {
  assert.deepEqual(
    typography('it', [
      ['a', 42],
      ['b', null]
    ]),
    []
  )
})

// Inline `{ es, en }` maps. Both CyberFiles and CyberFeeds shipped one in their
// suite list and read it with a language index, so the four other languages got
// `undefined`. The string never reaches a key, which is why only a shape check
// catches it.
const inlineMaps = (code) => [...code.matchAll(INLINE_LANGUAGE_MAP_RE)].length

test('an inline es/en literal is reported', () => {
  assert.equal(inlineMaps("short: { es: 'Reloj', en: 'Clock' }"), 1)
})

test('an inline map in either key order is reported', () => {
  assert.equal(inlineMaps("label: { en: 'Clock', es: 'Reloj' }"), 1)
})

test('a single-language object is not an inline map', () => {
  assert.equal(inlineMaps("label: { en: 'Clock' }"), 0)
  assert.equal(inlineMaps("label: { es: 'Reloj' }"), 0)
})

test('a catalog lookup is not an inline map', () => {
  // Moving the text into the catalog is the fix, so the check must accept it.
  assert.equal(inlineMaps('{t.suiteAppShort[app.slug as keyof typeof t.suiteAppShort]}'), 0)
})

test('emoji keyword tables are excluded by file, not by shape', () => {
  // `{ de: 'wut', fr: 'colère' }` is search data, matched against typed input,
  // and its fallback is deliberate. The guard skips that file by name.
  assert.equal(inlineMaps("ai: { de: 'wut', fr: 'colère', it: 'rabbia' }"), 0)
})
