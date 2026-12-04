#!/usr/bin/env node
/**
 * Tests for scripts/lib/key-reachability.mjs.
 *
 * Each case is an access idiom this app actually uses. They exist because the
 * previous regex scan was loosened twice to stop false failures, and the second
 * loosening made it accept any key whose last segment was a common word: an
 * orphan under `.title` would have survived. These pin both directions, so a
 * future "simplification" that reintroduces the false pass fails here.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

import {
  flattenCatalog,
  catalogSubtrees,
  within,
  resolvePrefix,
  collectAliases,
  findUnreachableKeys,
  readAllowList
} from '../scripts/lib/key-reachability.mjs'

const require = createRequire(import.meta.url)
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const ts = require(path.join(root, 'node_modules', 'typescript'))

/** Build a temp tree with the given files, run the scan, and clean up. */
function scan(files, catalog, allow = new Map()) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberfeeds-reach-'))
  try {
    for (const [name, contents] of Object.entries(files)) {
      const target = path.join(dir, 'src', name)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, contents)
    }
    return findUnreachableKeys({ root: dir, catalog, allow, ts })
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

const CATALOG = {
  about: { version: 'Version {version}', close: 'Close' },
  settings: { theme: 'Theme', themeDesc: 'Pick a theme' },
  onboarding: { add_one: '{count} feed', add_other: '{count} feeds', title: 'Welcome' },
  githubStar: { busy: 'Working', idle: 'Star' },
  mainProcess: { tray: { show: 'Show', hide: 'Hide' } },
  welcome: { greeting: 'Hello' }
}

test('flattenCatalog turns nesting into dotted keys and keeps plural suffixes', () => {
  const keys = [...flattenCatalog(CATALOG).keys()]
  assert.ok(keys.includes('about.version'))
  assert.ok(keys.includes('onboarding.add_one'))
  assert.ok(!keys.includes('onboarding.add'))
})

test('catalogSubtrees includes the root and every namespace', () => {
  const subtrees = catalogSubtrees([...flattenCatalog(CATALOG).keys()])
  assert.equal(subtrees.has(''), true)
  assert.equal(subtrees.has('mainProcess'), true)
  assert.equal(subtrees.has('mainProcess.tray'), true)
  assert.equal(subtrees.has('about.version'), false)
})

test('within matches a prefix, its children, and rejects a longer sibling name', () => {
  assert.equal(within('about.close', 'about'), true)
  assert.equal(within('about', 'about'), true)
  assert.equal(within('aboutUs', 'about'), false)
  assert.equal(within('anything', ''), true)
})

test('resolvePrefix follows a call, a chain and an alias', () => {
  const aliases = new Map([
    ['catalog', ''],
    ['t', ''],
    ['labels', 'settings']
  ])
  const parse = (code) => ts.createSourceFile('x.ts', code, ts.ScriptTarget.Latest, true)
  const call = parse('getTranslations(lang)').statements[0].expression
  assert.equal(resolvePrefix(call, aliases, ts), '')
  const chain = parse('t.settings.theme').statements[0].expression
  assert.equal(resolvePrefix(chain, aliases, ts), 'settings.theme')
  const alias = parse('labels.themeDesc').statements[0].expression
  assert.equal(resolvePrefix(alias, aliases, ts), 'settings.themeDesc')
  const unknown = parse('other.value').statements[0].expression
  assert.equal(resolvePrefix(unknown, aliases, ts), null)
})

test('collectAliases follows getTranslations, the hook and typed parameters', () => {
  const source = ts.createSourceFile(
    'x.ts',
    `
    import type { TranslationCatalog } from '@shared/translations'
    const catalog = getTranslations(lang)
    const t = catalog.mainProcess.tray
    function useX(t: TranslationCatalog) { return t.about.close }
    function App() { const { t } = useTranslation(); return t.about.close }
    `,
    ts.ScriptTarget.Latest,
    true
  )
  const aliases = collectAliases(source, ts)
  assert.equal(aliases.get('catalog'), '')
  assert.equal(aliases.get('t'), '')
})

test('a direct property chain reaches the key it names', () => {
  const result = scan(
    { 'a.tsx': 'const { t } = useTranslation()\nexport const x = t.about.version' },
    CATALOG
  )
  assert.ok(!result.unreachable.includes('about.version'))
  // The chain ends on a leaf, so the sibling stays unreachable.
  assert.ok(result.unreachable.includes('about.close'))
})

test('a chain that continues past the key still marks that key only', () => {
  // t.about.version.replace(...) must not excuse the whole `about` subtree.
  const result = scan(
    {
      'a.tsx':
        "const { t } = useTranslation()\nexport const v = t.about.version.replace('{version}', '1')"
    },
    CATALOG
  )
  assert.ok(!result.unreachable.includes('about.version'))
  assert.ok(result.unreachable.includes('about.close'))
})

test('a subtree alias reaches only its own namespace', () => {
  const result = scan(
    {
      'a.tsx': `
      const catalog = getTranslations(lang)
      const t = catalog.mainProcess.tray
      export const a = t.show
      export const b = t.hide
      `
    },
    CATALOG
  )
  assert.ok(!result.unreachable.includes('mainProcess.tray.show'))
  assert.ok(!result.unreachable.includes('mainProcess.tray.hide'))
  assert.ok(result.unreachable.includes('welcome.greeting'))
})

test('getTranslations(lang).feedErrors.x reaches the full path', () => {
  const catalog = { feedErrors: { http429: 'Too many', notAFeed: 'Not a feed' } }
  const result = scan(
    { 'a.ts': 'throw new Error(getTranslations(lang).feedErrors.http429)' },
    catalog
  )
  assert.deepEqual(result.unreachable, ['feedErrors.notAFeed'])
})

test('pluralFamily reaches the whole family through its base key', () => {
  const result = scan(
    {
      'a.tsx': "const { t } = useTranslation()\nexport const s = pluralFamily(t.onboarding, 'add')"
    },
    CATALOG
  )
  assert.ok(!result.unreachable.includes('onboarding.add_one'))
  assert.ok(!result.unreachable.includes('onboarding.add_other'))
})

test('an indexed subtree is fully reachable because the key cannot be enumerated', () => {
  const result = scan(
    {
      'a.ts': `
      import type { TranslationCatalog } from '@shared/translations'
      export function label(t: TranslationCatalog, state: keyof TranslationCatalog['githubStar']) {
        return t.githubStar[state]
      }
      `
    },
    CATALOG
  )
  assert.ok(!result.unreachable.includes('githubStar.busy'))
  assert.ok(!result.unreachable.includes('githubStar.idle'))
})

test('a dynamic index into a namespace reaches every member of it', () => {
  // AboutModal picks a status label with t.about.statuses[status].
  const catalog = { about: { statuses: { latest: 'Latest', error: 'Error' } } }
  const result = scan(
    { 'a.tsx': 'const { t } = useTranslation()\nexport const s = t.about.statuses[status]' },
    catalog
  )
  assert.deepEqual(result.unreachable, [])
})

test('an interpolated key still counts as a reference to that key', () => {
  // `${t.doctor.issuesFound}` reads one key inside a template literal.
  const catalog = { doctor: { issuesFound: 'Issues', noIssues: 'None' } }
  const result = scan(
    { 'a.tsx': 'const { t } = useTranslation()\nexport const s = `${n} ${t.doctor.issuesFound}`' },
    catalog
  )
  assert.deepEqual(result.unreachable, ['doctor.noIssues'])
})

test('a key spelled as a bare string literal counts as a reference', () => {
  const result = scan({ 'a.ts': "export const KEY = 'welcome.greeting'" }, CATALOG)
  assert.ok(!result.unreachable.includes('welcome.greeting'))
})

test('a common last segment does not keep an orphan alive', () => {
  // The regression the old suffix rule allowed: `.title` matched anywhere.
  const catalog = { onboarding: { title: 'Welcome' }, about: { title: 'About' } }
  const result = scan(
    { 'a.tsx': 'const { t } = useTranslation()\nexport const x = t.about.title' },
    catalog
  )
  assert.deepEqual(result.unreachable, ['onboarding.title'])
})

test('the allow list keeps a key alive and needs no reason to be honoured here', () => {
  const catalog = { a: { b: 'B' } }
  const result = scan({ 'a.ts': 'export const x = 1' }, catalog, new Map([['a.b', 'staged']]))
  assert.deepEqual(result.unreachable, [])
})

test('the scan throws when there is no source, instead of reporting a clean tree', () => {
  assert.throws(() => scan({ 'a.d.ts': 'export type X = 1' }, CATALOG), /no source file/)
})

test('against the real source, no shipped key is unreachable', () => {
  // End to end: the repository's own catalogs and files, the same combination
  // `npm run i18n:check` uses. A failure here means either a key lost its UI or
  // the resolver stopped understanding an access idiom.
  const catalog = JSON.parse(fs.readFileSync(path.join(root, 'src/shared/locales/en.json'), 'utf8'))
  const result = findUnreachableKeys({ root, catalog, allow: new Map(), ts })
  assert.deepEqual(result.unreachable, [])
})

test('a catalog key with no caller is caught in the real tree', () => {
  // The regression this guard exists for: adding a key nobody reads. It is
  // injected into a copy of the catalog, so the repository is never touched.
  const catalog = JSON.parse(fs.readFileSync(path.join(root, 'src/shared/locales/en.json'), 'utf8'))
  catalog.about = { ...catalog.about, anOrphanNobodyReads: 'Orphan' }
  const result = findUnreachableKeys({ root, catalog, allow: new Map(), ts })
  assert.deepEqual(result.unreachable, ['about.anOrphanNobodyReads'])
})

test('an allow-list entry without a reason is reported by readAllowList', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberfeeds-allow-'))
  try {
    fs.mkdirSync(path.join(dir, 'scripts'), { recursive: true })
    fs.writeFileSync(
      path.join(dir, 'scripts', 'unused-keys.json'),
      JSON.stringify({ allowUnusedKeys: [{ key: 'about.close' }, { key: 'x', reason: 'kept' }] })
    )
    const { allow, problems } = readAllowList(dir)
    assert.equal(allow.has('x'), true)
    assert.equal(problems.length, 1)
    assert.match(problems[0], /about\.close/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
