#!/usr/bin/env node
/**
 * Tests for the pure helpers behind i18n:check.
 *
 * The guard exports typographyProblems, so these assertions reach the rules
 * without running every check.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

import {
  typographyProblems,
  inlineLanguageMapProblems,
  catalogMapKeys,
  hasFailures,
  recordFailure,
  resetFailures
} from '../scripts/check-i18n.mjs'

const LOCALES = JSON.parse(
  fs.readFileSync(new URL('../src/shared/languages.json', import.meta.url), 'utf8')
).languages.map((language) => language.code)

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

// Per-language tables. Both CyberFiles and CyberFeeds shipped one in their suite
// list and read it with a language index, so the four other languages got
// `undefined`. No key is involved, which is why no other check sees it. The rule
// counts languages rather than matching a shape: a correct six-language table
// still writes `en, es` on one line.
const table = (body) => `const TABLE = {
${body}
};
`
const entry = (name, value) => `  ${name}: { ${value} },`
const tableProblems = (code) => inlineLanguageMapProblems(code, LOCALES)
const SIX = LOCALES.map((code) => `${code}: '${code}'`).join(', ')

test('a two-language entry is reported with the codes it lacks', () => {
  const found = tableProblems(table(entry('cyberfeeds', "es: 'Feeds', en: 'Feeds'")))
  assert.equal(found.length, 1)
  assert.equal(found[0].entry, 'cyberfeeds')
  assert.deepEqual(found[0].missing, ['de', 'fr', 'it', 'pt'])
})

test('a correct six-language table passes', () => {
  assert.deepEqual(tableProblems(table(entry('cyberfeeds', SIX))), [])
})

test('a partial revert is reported even when a sibling entry is complete', () => {
  const source = `${table(entry('cyberfeeds', SIX))}
${table(entry('cyberwall', "en: 'Wall', es: 'Muro'"))}`
  const found = tableProblems(source)
  assert.equal(found.length, 1)
  assert.equal(found[0].entry, 'cyberwall')
})

test('a single shipped code on its own is reported too', () => {
  // Stricter than the pair match this replaced: `{ en: 'Clock' }` works in one
  // language out of six, which is the same defect as `{ es, en }`.
  const found = tableProblems(table(entry('label', "en: 'Clock'")))
  assert.equal(found.length, 1)
  assert.deepEqual(found[0].missing, ['es', 'de', 'fr', 'it', 'pt'])
})

test('a catalog lookup is not a per-language table', () => {
  // Moving the text into the catalog is the fix, so the check must accept it.
  const value = 't.suiteAppShort[app.slug as keyof typeof t.suiteAppShort]'
  assert.deepEqual(tableProblems(table(entry('cyberfeeds', value))), [])
})

test('a keyword table using only unshipped codes is not per-language text', () => {
  // Search terms matched against typed input are data, not catalog text: they
  // carry no shipped code, so the rule leaves them alone without a skip entry.
  assert.deepEqual(tableProblems(table(entry('ai', "ja: '怒り', ko: '분노'"))), [])
})

test('an entry nested two levels deep is still found', () => {
  const nested = `const TABLE = {
  cyberfeeds: { short: { ${SIX} } },
};
`
  assert.deepEqual(tableProblems(nested), [])
  const partial = `const TABLE = {
  cyberfeeds: { short: { en: 'Feeds', es: 'Feeds' } },
};
`
  const found = tableProblems(partial)
  assert.equal(found.length, 1)
  assert.deepEqual(found[0].missing, ['de', 'fr', 'it', 'pt'])
})

test('locale files that disagree with the registry fail the guard', () => {
  // Regression: an orphan locale file printed a summary but exited 0.
  resetFailures()
  assert.equal(hasFailures(true), false)
  assert.equal(hasFailures(false), true)
})

test('any recorded category fails the guard, even when no caller checks it', () => {
  resetFailures()
  recordFailure('Used keys')
  assert.equal(hasFailures(true), true)
  resetFailures()
  assert.equal(hasFailures(true), false)
})

test('a flat const language map is detected regardless of its name casing', () => {
  const flatShort = `const SHORT = { en: 'Hi', es: 'Hola' };`
  const found = tableProblems(flatShort)
  assert.equal(found.length, 1)
  assert.equal(found[0].flat, true)
  assert.deepEqual(found[0].missing, ['de', 'fr', 'it', 'pt'])

  const lowerNested = `const labels = {
  app: { en: 'Feeds', es: 'Feeds' },
};`
  const nested = tableProblems(lowerNested)
  assert.equal(nested.length, 1)
  assert.deepEqual(nested[0].missing, ['de', 'fr', 'it', 'pt'])

  assert.deepEqual(tableProblems(`const SHORT = { ${SIX} };`), [])
})

test('catalogMapKeys reads shorthand and named entries from the CATALOGS map', () => {
  const keys = catalogMapKeys(
    `const CATALOGS: Record<string, unknown> = { de, en, es: spanish, fr: french }`
  )
  assert.deepEqual(keys, ['de', 'en', 'es', 'fr'])
})
