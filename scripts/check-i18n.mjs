#!/usr/bin/env node
/**
 * i18n guard: fails when a shipped locale and the catalog the UI actually reads
 * disagree.
 *
 * Checked here:
 *  - Every registered language has a locale file, and no orphan file ships.
 *  - Key parity against the reference language, including keys the code reads
 *    but no locale defines yet.
 *  - Orphaned keys: present in a locale but gone from the reference.
 *  - Empty values.
 *  - Placeholder parity, including extra plural forms a target language needs.
 *  - Plural categories reachable through Intl.PluralRules.
 *  - Keys used by the source that live outside a `t('...')` call.
 *  - The installer language list against the registry, LCID by LCID.
 *
 * The language list is read from `src/shared/languages.json`, the same file the
 * app and the installer use, so the guard and the runtime cannot disagree about
 * which languages exist.
 *
 * Usage: npm run i18n:check
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { findUnreachableKeys, loadTypeScript, readAllowList } from './lib/key-reachability.mjs'

const require = createRequire(import.meta.url)
const __dirname = path.dirname(fileURLToPath(import.meta.url))

const root = path.join(__dirname, '..')
const localesDir = path.join(root, 'src', 'shared', 'locales')
const registryPath = path.join(root, 'src', 'shared', 'languages.json')

const PLACEHOLDER_RE = /\{\{?\s*([a-zA-Z0-9_.]+)\s*\}?\}/g
/** CLDR plural categories, as i18next splits a counted string into `<key>_<category>`. */
const PLURAL_SUFFIX_RE = /^(.*)_(zero|one|two|few|many|other)$/
/** Sample counts that exercise the categories each shipped language selects. */
const PLURAL_SAMPLES = [0, 1, 2, 5, 1000000, 2000000]

/**
 * Per-category failure counts. One summary at the end instead of scattered
 * messages, matching the block CyberPaste's and CyberSnap's guards print.
 */
const failures = new Map()

export function recordFailure(category, count = 1) {
  if (count <= 0) return
  failures.set(category, (failures.get(category) ?? 0) + count)
}

/**
 * Whether the guard must exit non-zero. Every recorded category counts, not
 * only the ones a caller remembered to check, and the locale files themselves
 * must agree with the registry.
 */
export function hasFailures(filesOk = true) {
  return !filesOk || failures.size > 0
}

export function resetFailures() {
  failures.clear()
}

function printFailureSummary() {
  if (failures.size === 0) return
  const total = [...failures.values()].reduce((sum, count) => sum + count, 0)
  console.error(`\nLocalization: ${total} problem(s) found:`)
  for (const [category, count] of [...failures.entries()].sort((a, b) => b[1] - a[1])) {
    console.error(`  ${category.padEnd(32)} ${count}`)
  }
}

function readRegistry() {
  try {
    return JSON.parse(fs.readFileSync(registryPath, 'utf8'))
  } catch (error) {
    console.error(`i18n:check: cannot read src/shared/languages.json: ${error.message}`)
    process.exit(1)
  }
}

function flatten(value, prefix = '', acc = new Set()) {
  for (const [key, child] of Object.entries(value)) {
    if (child && typeof child === 'object') flatten(child, `${prefix}${key}.`, acc)
    else acc.add(`${prefix}${key}`)
  }
  return acc
}

function flattenValues(value, prefix = '', acc = new Map()) {
  for (const [key, child] of Object.entries(value)) {
    if (child && typeof child === 'object') flattenValues(child, `${prefix}${key}.`, acc)
    else acc.set(`${prefix}${key}`, String(child))
  }
  return acc
}

function placeholders(value) {
  return [...String(value).matchAll(PLACEHOLDER_RE)]
    .map((match) => match[1])
    .sort()
    .join(',')
}

/**
 * Typographic defects the automatic translation passes left behind. They pass
 * every key and placeholder check and only show up when the interface is read
 * in the app, so each one is spelled out as a rule scoped to its language.
 *
 * Italian: a space after an elision ("un' istanza", "l' elenco"), or an ASCII
 * "e'" standing in for "è". Ported from CyberFiles' guard.
 */
const TYPOGRAPHY_RULES = [
  {
    codes: ['it'],
    rule: 'space after an apostrophe',
    // Only elided particles take an apostrophe directly before a word. The
    // list is explicit because a bare match also hits the apocope "un po' e",
    // which is correct Italian.
    re: /\b(?:l|un|una|uno|all|dall|nell|sull|coll|dell|quest|quell|anch|dov|com|n|m|t|s|c|v|gl)' [A-Za-zÀ-ÿ]/i,
    hint: "Italian elides without a space: un'istanza, All'avvio."
  },
  {
    codes: ['it'],
    rule: 'ASCII "e\'" for "è"',
    re: /\b[EAea]'(?=\s|$|[.,;:!?])/,
    hint: 'Write è (or the correct accented vowel), not an apostrophe.'
  }
]

/** The sort menu's two labels, identical in every shipped language. */
const SORT_LABELS = { quickAccessSortName: 'A–Z', quickAccessSortNameDescending: 'Z–A' }

/** Every typographic defect in one catalog, as {key, rule, hint, value}. */
function typographyProblems(code, values) {
  const problems = []
  // `values` is the flattened [key, value] map main() already built.
  for (const [key, value] of values) {
    if (typeof value !== 'string') continue
    for (const rule of TYPOGRAPHY_RULES) {
      if (!rule.codes.includes(code)) continue
      if (rule.re.test(value)) {
        problems.push({ key, rule: rule.rule, hint: rule.hint, value })
      }
    }
    const leaf = key.split('.').pop()
    if (leaf in SORT_LABELS && value !== SORT_LABELS[leaf]) {
      // The separator is an en dash, not a hyphen: `A-Z` reads as a range of
      // three characters next to the app's typography, so it is reported
      // separately instead of as a garbage label.
      const ascii = /^[A-Za-z]-[A-Za-z]$/.test(value)
      problems.push({
        key,
        rule: ascii ? 'ASCII hyphen in a sort label' : 'corrupted sort label',
        hint: ascii
          ? `Use an en dash: ${SORT_LABELS[leaf]}, not ${value}.`
          : `The sort buttons read ${SORT_LABELS[leaf]} in every language.`,
        value
      })
    }
  }
  return problems
}

export {
  typographyProblems,
  TYPOGRAPHY_RULES,
  SORT_LABELS,
  catalogMapKeys,
  checkInlineLanguageMaps,
  inlineLanguageMapProblems
}

/** Base key of a plural form, or null when the key is not a plural form. */
function pluralBase(key) {
  const match = PLURAL_SUFFIX_RE.exec(key)
  return match ? match[1] : null
}

/**
 * True when `key` is a plural form whose base family exists in the reference, so
 * the extra category is legitimate target-language grammar rather than a leftover
 * from a renamed or removed feature.
 */
function isExtraPluralForm(key, reference) {
  const base = pluralBase(key)
  if (base === null) return false
  return [...reference.keys()].some((referenceKey) => pluralBase(referenceKey) === base)
}

/**
 * Reference value for the same placeholder comparison. The matching category
 * wins, because `_one` and `_other` can legitimately carry different
 * placeholders; `_other` keeps the comparison meaningful when the reference
 * language lacks the exact form.
 */
function pluralReference(reference, base, category) {
  const sameFamily = [...reference.entries()].filter(([key]) => pluralBase(key) === base)
  if (sameFamily.length === 0) return undefined
  const exact = sameFamily.find(([key]) => key.endsWith(`_${category}`))
  if (exact) return exact[1]
  const other = sameFamily.find(([key]) => key.endsWith('_other'))
  if (other) return other[1]
  return sameFamily[0][1]
}

function* sourceFiles(dir, extensions) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules') continue
      yield* sourceFiles(full, extensions)
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      yield full
    }
  }
}

/**
 * Keys the source reads from a catalog without a literal `t()` argument: typed
 * references such as `t.githubStar[state]` and `catalog.mainProcess.tray`.
 * Dynamic keys are not enumerable, so this records the namespace prefixes the
 * code is known to reach into and validates them as families.
 */
function collectNamespaceRoots(values) {
  const roots = new Set()
  for (const key of values.keys()) {
    const [first] = key.split('.')
    if (first) roots.add(first)
  }
  return roots
}

/**
 * A per-language table that misses a language the app ships.
 *
 * The suite clips these out or adds a language and forgets them, so they end up
 * rendering one language for most readers or nothing at all. CyberFiles shipped
 * `short: { es, en }` in its suite list and CyberFeeds did the same: the list
 * read `app.short[lang]`, and German, French, Italian and Portuguese got
 * `undefined`. No catalog key is involved, which is why no other check sees it.
 *
 * The rule counts languages, it does not match a shape. A correct six-language
 * table still writes `en: '…', es: '…'` on one line, so a pair match would fail
 * the fix along with the bug. Each entry is checked on its own: reading the
 * codes for a whole block passes as soon as one entry names them all, which is
 * how a partial revert slips through.
 *
 * A file whose per-language terms are data rather than text goes in the skip
 * map with the reason written next to it.
 */
const INLINE_LANGUAGE_MAP_SKIP = new Map()
const CONST_OBJECT_RE = /\b(?:export\s+)?const\s+([A-Za-z_$][\w$]*)(?:\s*:\s*[^=]+)?\s*=\s*\{/g
const ENTRY_HEAD_RE = /([A-Za-z_$][\w$]*)\s*:\s*\{/g
const LANGUAGE_KEY_RE = /(?:^|[\s{,])([a-z]{2})\s*:\s*['"`]/g

/**
 * The top-level text of an object body: nested braces are skipped, while quoted
 * strings stay intact so a flat `{ en: '…' }` map can be read by the same key
 * pattern as nested entries.
 */
function topLevelText(body) {
  let out = ''
  let depth = 0
  let quote = null
  for (let i = 0; i < body.length; i += 1) {
    const char = body[i]
    if (quote) {
      if (char === '\\') {
        if (depth === 0) out += char + (body[i + 1] ?? '')
        i += 1
        continue
      }
      if (char === quote) quote = null
      if (depth === 0) out += char
      continue
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char
      if (depth === 0) out += char
      continue
    }
    if (char === '{' || char === '[' || char === '(') {
      if (depth === 0) out += ' '
      depth += 1
      continue
    }
    if (char === '}' || char === ']' || char === ')') {
      depth = Math.max(0, depth - 1)
      continue
    }
    if (depth === 0) out += char
  }
  return out
}

/** Keys of the CATALOGS map in src/shared/translations.ts, or null when absent. */
function catalogMapKeys(source) {
  const ts = loadTypeScript(root)
  const sf = ts.createSourceFile(
    'translations.ts',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS
  )
  let keys = null
  const visit = (node) => {
    if (keys !== null) return
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'CATALOGS' &&
      node.initializer &&
      ts.isObjectLiteralExpression(node.initializer)
    ) {
      keys = node.initializer.properties
        .map((property) => {
          if (ts.isShorthandPropertyAssignment(property)) return property.name.text
          if (
            ts.isPropertyAssignment(property) &&
            (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))
          ) {
            return property.name.text
          }
          return null
        })
        .filter((key) => typeof key === 'string')
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return keys
}

function checkCatalogMap(codes) {
  const file = path.join(root, 'src', 'shared', 'translations.ts')
  let keys
  try {
    keys = catalogMapKeys(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    console.error(`i18n:check: cannot read src/shared/translations.ts: ${error.message}`)
    recordFailure('Catalog map')
    return false
  }
  if (!keys) {
    console.error('i18n:check: src/shared/translations.ts has no CATALOGS map')
    recordFailure('Catalog map')
    return false
  }
  const missing = codes.filter((code) => !keys.includes(code))
  const extra = keys.filter((code) => !codes.includes(code))
  if (missing.length > 0 || extra.length > 0) {
    if (missing.length > 0) {
      console.error(
        `i18n:check: CATALOGS map is missing registered language(s): ${missing.join(', ')}`
      )
      recordFailure('Catalog map', missing.length)
    }
    if (extra.length > 0) {
      console.error(`i18n:check: CATALOGS map has unregistered language(s): ${extra.join(', ')}`)
      recordFailure('Catalog map', extra.length)
    }
    return false
  }
  return true
}

/** Index of the `}` that closes the `{` at `open`, or -1 when unbalanced. */
function closingBrace(source, open) {
  let depth = 0
  for (let i = open; i < source.length; i += 1) {
    const char = source[i]
    if (char === '{') depth += 1
    else if (char === '}') {
      depth -= 1
      if (depth === 0) return i
    }
  }
  return -1
}

function inlineLanguageMapProblems(source, locales) {
  const problems = []
  const shipped = new Set(locales)
  for (const block of source.matchAll(CONST_OBJECT_RE)) {
    const [, name] = block
    const open = block.index + block[0].length - 1
    const close = closingBrace(source, open)
    if (close === -1) continue
    const body = source.slice(open + 1, close)
    const flatPresent = new Set(
      [...topLevelText(body).matchAll(LANGUAGE_KEY_RE)].map((match) => match[1])
    )
    if ([...flatPresent].some((code) => shipped.has(code))) {
      const missing = locales.filter((code) => !flatPresent.has(code))
      if (missing.length > 0) {
        const line = source.slice(0, open).split('\n').length
        problems.push({ name, entry: null, flat: true, missing, line })
      }
    }
    for (const entry of body.matchAll(ENTRY_HEAD_RE)) {
      const entryOpen = entry.index + entry[0].length - 1
      const entryClose = closingBrace(body, entryOpen)
      const entryBody =
        entryClose === -1 ? body.slice(entryOpen + 1) : body.slice(entryOpen + 1, entryClose)
      const present = new Set([...entryBody.matchAll(LANGUAGE_KEY_RE)].map((m) => m[1]))
      // A per-language entry names a shipped code anywhere inside it.
      if (![...present].some((code) => shipped.has(code))) continue
      const missing = locales.filter((code) => !present.has(code))
      if (missing.length === 0) continue
      const line = source.slice(0, open + 1 + entry.index).split('\n').length
      // A nested entry repeats what its parent already carries; report the
      // outermost one only. Flat maps and nested entries have distinct lines.
      if (problems.some((problem) => !problem.flat && problem.line === line)) continue
      problems.push({ name, entry: entry[1], missing, line })
    }
  }
  return problems
}

function checkInlineLanguageMaps(codes) {
  const files = [...sourceFiles(path.join(root, 'src'), ['.ts', '.tsx'])]
  const problems = []
  for (const file of files) {
    const relative = path.relative(root, file).replace(/\\/g, '/')
    if (INLINE_LANGUAGE_MAP_SKIP.has(relative)) continue
    const source = fs.readFileSync(file, 'utf8')
    for (const problem of inlineLanguageMapProblems(source, codes)) {
      const label = problem.flat ? problem.name : `${problem.name}.${problem.entry}`
      problems.push(`${relative}:${problem.line}  ${label} lacks ${problem.missing.join(', ')}`)
    }
  }
  if (problems.length === 0) return false
  console.error(`i18n:check: ${problems.length} per-language table(s) miss a shipped language:`)
  for (const problem of problems) console.error(`  - ${problem}`)
  console.error('  Add the missing languages, or move the text into every shipped catalog.')
  recordFailure('Inline language maps', problems.length)
  return true
}

/**
 * Catalog keys no source can reach.
 *
 * A label that loses its UI keeps its key, gets translated six times, and nobody
 * notices until someone greps for it. CyberFeeds reads the catalog as a typed
 * object, so a removed property is already a compile error; what typecheck
 * cannot see is a key nobody removed, which is what this reports.
 *
 * The scan lives in `scripts/lib/key-reachability.mjs` and parses the source
 * instead of grepping it. A regex could not follow this app's access idioms
 * (`useTranslation()`, `const t = catalog.mainProcess.tray`, `pluralFamily(t.onboarding, 'add')`,
 * `t.githubStar[state]`, `getTranslations(lang).feedErrors`), and loosening it to
 * compensate accepted any key whose last segment was a common word, which hid
 * drift instead of reporting it. The module resolves each binding, so a key is
 * only excused when some code can really reach it.
 *
 * `scripts/unused-keys.json` holds an allow list for the rare key this still
 * cannot follow; every entry needs a reason in the same file.
 */
async function checkUnusedKeys(referenceCatalog) {
  const { allow, problems } = readAllowList(root)
  let failed = false
  for (const problem of problems) {
    console.error(`i18n:check: ${problem}`)
    recordFailure('Unused keys')
    failed = true
  }

  let result
  try {
    result = findUnreachableKeys({
      root,
      catalog: referenceCatalog,
      allow,
      ts: loadTypeScript(root)
    })
  } catch (error) {
    // The module throws when the source tree is empty: a scan that reads nothing
    // would pass every comparison below and report a clean tree.
    console.error(`i18n:check: the unused-key scan cannot be trusted: ${error.message}`)
    recordFailure('Unused keys')
    return true
  }

  if (result.unreachable.length > 0) {
    console.error(`i18n:check: ${result.unreachable.length} catalog key(s) no source can reach:`)
    for (const key of result.unreachable) console.error(`  - ${key}`)
    console.error(
      '  Remove them from every locale, or list them in scripts/unused-keys.json with a reason.'
    )
    recordFailure('Unused keys', result.unreachable.length)
    failed = true
  }
  return failed
}

function checkRegistry(registry) {
  const codes = registry.languages.map((language) => language.code)
  if (codes.length === 0) {
    console.error('i18n:check: languages.json registers no language')
    recordFailure('Registry')
    return false
  }
  if (!codes.includes(registry.defaultLanguage)) {
    console.error(
      `i18n:check: defaultLanguage "${registry.defaultLanguage}" is not a registered code`
    )
    recordFailure('Registry')
    return false
  }
  const duplicates = codes.filter((code, index) => codes.indexOf(code) !== index)
  if (duplicates.length > 0) {
    console.error(`i18n:check: duplicated codes in languages.json: ${duplicates.join(', ')}`)
    recordFailure('Registry', duplicates.length)
    return false
  }
  for (const language of registry.languages) {
    for (const field of ['nativeName', 'htmlLang', 'intlLocale', 'nsisLanguage']) {
      if (!language[field] || typeof language[field] !== 'string') {
        console.error(`i18n:check: language "${language.code}" has no ${field}`)
        recordFailure('Registry')
      }
    }
  }
  return codes
}

function checkLocaleFiles(codes) {
  const present = fs
    .readdirSync(localesDir)
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -'.json'.length))
  const missing = codes.filter((code) => !present.includes(code))
  const orphaned = present.filter((code) => !codes.includes(code))
  if (missing.length > 0) {
    console.error(`i18n:check: no locale file for: ${missing.join(', ')}`)
    recordFailure('Missing locale files', missing.length)
  }
  if (orphaned.length > 0) {
    console.error(`i18n:check: locale file without a registry entry: ${orphaned.join(', ')}`)
    recordFailure('Orphan locale files', orphaned.length)
  }
  return missing.length === 0 && orphaned.length === 0
}

async function main() {
  const registry = readRegistry()
  const codes = checkRegistry(registry)
  if (!codes) {
    printFailureSummary()
    process.exitCode = 1
    return
  }
  const filesOk = checkLocaleFiles(codes)
  const referenceCode = registry.defaultLanguage

  let reference
  let referenceTree
  try {
    referenceTree = JSON.parse(
      fs.readFileSync(path.join(localesDir, `${referenceCode}.json`), 'utf8')
    )
    reference = flattenValues(referenceTree)
  } catch (error) {
    console.error(`i18n:check: cannot parse ${referenceCode}.json: ${error.message}`)
    printFailureSummary()
    process.exitCode = 1
    return
  }

  const referenceRoots = collectNamespaceRoots(reference)
  let failed = false
  if (!checkCatalogMap(codes)) failed = true

  for (const code of codes) {
    const file = path.join(localesDir, `${code}.json`)
    let parsed
    try {
      parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
    } catch (error) {
      console.error(`i18n:check: cannot parse ${code}.json: ${error.message}`)
      recordFailure('Unparsable locale')
      failed = true
      continue
    }
    const available = flatten(parsed)
    const values = flattenValues(parsed)

    // Key parity. The reference defines the shape; a translation may carry extra
    // plural categories but nothing else.
    const missing = [...reference.keys()]
      .filter((key) => !available.has(key) && !isExtraPluralForm(key, available))
      .sort()
    if (missing.length > 0) {
      console.error(`i18n:check: ${missing.length} key(s) missing in ${code}.json:`)
      for (const key of missing) console.error(`  - ${key}`)
      recordFailure('Missing keys', missing.length)
      failed = true
    } else {
      console.log(`i18n:check: ${code}.json covers all ${reference.size} reference keys`)
    }

    const orphaned = [...available]
      .filter((key) => !reference.has(key) && !isExtraPluralForm(key, reference))
      .sort()
    if (orphaned.length > 0) {
      console.error(
        `i18n:check: ${orphaned.length} orphaned key(s) in ${code}.json (not in ${referenceCode}.json):`
      )
      for (const key of orphaned) console.error(`  - ${key}`)
      recordFailure('Orphaned keys', orphaned.length)
      failed = true
    }

    // A namespace the code reaches into must exist here too.
    const missingRoots = [...referenceRoots].filter((namespace) => {
      return ![...available].some((key) => key === namespace || key.startsWith(`${namespace}.`))
    })
    if (missingRoots.length > 0) {
      console.error(
        `i18n:check: ${code}.json has no "${missingRoots.join('", "')}" namespace, which the UI reads`
      )
      recordFailure('Missing namespaces', missingRoots.length)
      failed = true
    }

    // Empty values render as blank labels: treat them as missing.
    const empty = [...values.entries()]
      .filter(([, value]) => value.trim() === '')
      .map(([key]) => key)
      .sort()
    if (empty.length > 0) {
      console.error(`i18n:check: ${empty.length} empty value(s) in ${code}.json:`)
      for (const key of empty) console.error(`  - ${key}`)
      recordFailure('Empty values', empty.length)
      failed = true
    }

    // A translation that drops or renames an interpolation token renders a
    // literal {{placeholder}} or loses the value entirely.
    const brokenPlaceholders = [...values.keys()]
      .map((key) => {
        if (reference.has(key)) return { key, expected: reference.get(key) }
        const base = pluralBase(key)
        if (base !== null) {
          const category = key.slice(base.length + 1)
          const sibling = pluralReference(reference, base, category)
          if (sibling !== undefined) return { key, expected: sibling }
        }
        return null
      })
      .filter((entry) => entry !== null)
      .filter((entry) => placeholders(entry.expected) !== placeholders(values.get(entry.key)))
      .map((entry) => ({
        key: entry.key,
        expected: placeholders(entry.expected),
        actual: placeholders(values.get(entry.key))
      }))
      .sort((a, b) => a.key.localeCompare(b.key))
    if (brokenPlaceholders.length > 0) {
      console.error(
        `i18n:check: ${brokenPlaceholders.length} placeholder mismatch(es) in ${code}.json:`
      )
      for (const entry of brokenPlaceholders) {
        console.error(
          `  - ${entry.key}: ${referenceCode} has [${entry.expected}], ${code} has [${entry.actual}]`
        )
      }
      recordFailure('Placeholder mismatches', brokenPlaceholders.length)
      failed = true
    }

    const typographic = typographyProblems(code, values)
    if (typographic.length > 0) {
      console.error(`i18n:check: ${typographic.length} typographic defect(s) in ${code}.json:`)
      for (const { key, rule, hint, value } of typographic) {
        console.error(`  - ${key} [${rule}] ${JSON.stringify(value)}`)
        console.error(`      ${hint}`)
      }
      recordFailure('Typography', typographic.length)
      failed = true
    }

    // Plural families must cover every category this language can select.
    // i18next resolves `key_<category>` and falls back to the plain key, so a
    // missing category silently shows the wrong form.
    const families = new Set(
      [...values.keys()]
        .filter((key) => PLURAL_SUFFIX_RE.test(key))
        .map((key) => pluralBase(key))
        .filter((base) => base !== null)
    )
    if (families.size > 0) {
      const rules = new Intl.PluralRules(code)
      const reachable = new Set()
      for (const sample of PLURAL_SAMPLES) reachable.add(rules.select(sample))
      for (const family of families) {
        const present = new Set(
          [...values.keys()]
            .filter((key) => key.startsWith(`${family}_`))
            .map((key) => key.slice(family.length + 1))
        )
        for (const category of reachable) {
          if (!present.has(category)) {
            console.error(
              `i18n:check: ${code}.json: ${family}_${category} is missing (the language selects it)`
            )
            recordFailure('Plural categories')
            failed = true
          }
        }
      }
    }
  }

  if (checkCountedFamilies(referenceCode, reference)) failed = true
  if (await checkUnusedKeys(referenceTree)) failed = true
  if (checkInlineLanguageMaps(codes)) failed = true
  checkUsedKeys(reference)
  checkInstallerLanguages(registry)
  const failedOverall = failed || hasFailures(filesOk)
  printFailureSummary()
  if (failedOverall) process.exitCode = 1
  if (!failedOverall) {
    console.log(
      `i18n:check: ${codes.length} locale(s) verified against ${referenceCode}.json (${reference.size} keys)`
    )
  }
}

/**
 * Every string that interpolates a count needs a plural family.
 *
 * The catalog is a typed object, so a call site reads `t.welcome.activeFeeds`
 * and does `.replace('{count}', String(n))` itself. That works for one language
 * and breaks for the rest: French and Portuguese select the `one` category at 0,
 * and Spanish, French, Italian and Portuguese add `many` at a million. Without
 * a family the only available form gets used for every count, which is how
 * "1 actifs" and "1 nuevos" reach the screen.
 *
 * The check reads the reference catalog: any value with `{count}` or `{n}` must
 * either carry a `_<category>` sibling of its own or be a `_<category>` form of
 * a family that does.
 */
function checkCountedFamilies(referenceCode, reference) {
  const COUNTED_RE = /\{\{?\s*(count|n)\s*\}?\}/
  const bases = new Set()
  for (const key of reference.keys()) {
    const base = pluralBase(key)
    if (base !== null) bases.add(base)
  }

  const counted = [...reference.entries()]
    .filter(([key]) => !PLURAL_SUFFIX_RE.test(key))
    .filter(([, value]) => COUNTED_RE.test(value))
    .filter(([key]) => !bases.has(key))
    .sort((a, b) => a[0].localeCompare(b[0]))

  if (counted.length === 0) return false

  console.error(
    `i18n:check: ${counted.length} counted string(s) in ${referenceCode}.json have no plural family:`
  )
  for (const [key, value] of counted) console.error(`  - ${key}: "${value}"`)
  console.error(
    `  Add ${referenceCode} forms for every category each language selects, e.g. "${counted[0][0]}_one".`
  )
  recordFailure('Counted strings without a family', counted.length)
  return true
}

/**
 * Catalog paths the source reads, e.g. `t.settings.general.language`.
 *
 * This is a coverage report, not a failure mode. Because the catalog is a typed
 * object, a key the source reads and no locale defines is already a compile
 * error in `npm run typecheck`, which is a stronger guard than any regex here.
 * What this counts is how much of the UI actually goes through the catalog, so a
 * new surface that reads text from somewhere else is visible in the output.
 */
const STATIC_PATH_RE = /\bt\.([a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_]+)+)/g

function checkUsedKeys(reference) {
  const sourceDir = path.join(root, 'src')
  const used = new Set()
  for (const file of sourceFiles(sourceDir, ['.ts', '.tsx'])) {
    const source = fs.readFileSync(file, 'utf8')
    for (const match of source.matchAll(STATIC_PATH_RE)) {
      if (reference.has(match[1])) used.add(match[1])
    }
  }
  console.log(`i18n:check: ${used.size} catalog key(s) are read as literal paths by the source`)
}

/**
 * The NSIS bundle loads one language table per configured entry, and a
 * `LangString` missing for one of those tables is only a warning there while
 * makensis runs with -WX: the build fails late, after packaging. Compare the
 * configured list against the registry, and the per-language strings the custom
 * installer page needs against the LCIDs electron-builder derives.
 *
 * The LCID for each code comes from electron-builder's own tables, so a change
 * in how it normalizes a code cannot silently desynchronize this check.
 * `build/installer.nsh` holds the translated strings; it is optional, so a build
 * with no custom page passes without it.
 */
/** Codes electron-builder knows, and the LCID it resolves them to. */
function electronBuilderLangs() {
  try {
    return require('app-builder-lib/out/util/langs')
  } catch (error) {
    console.error('i18n:check: cannot load app-builder-lib for the installer LCIDs')
    throw error
  }
}

/** Resolve each registered code into the LCID the installer loads for it. */
function installerLcids(registry, langs) {
  const resolved = new Map()
  for (const language of registry.languages) {
    const withRegion = langs.toLangWithRegion(String(language.code).replace('-', '_'))
    const lcid = langs.lcid[withRegion]
    if (lcid == null) {
      console.error(
        `i18n:check: electron-builder has no installer LCID for "${language.code}" (${withRegion})`
      )
      recordFailure('Installer language drift')
      process.exitCode = 1
      continue
    }
    resolved.set(language.code, String(lcid))
  }
  return resolved
}

function checkInstallerLanguages(registry) {
  const configPath = path.join(root, 'electron-builder.yml')
  let configured
  try {
    const config = fs.readFileSync(configPath, 'utf8')
    const match = config.match(/^\s{2}installerLanguages:\s*\n((?:\s*-\s*\S+\n)+)/m)
    configured = match
      ? match[1]
          .split('\n')
          .map((line) => line.replace(/^\s*-\s*/, '').trim())
          .filter(Boolean)
      : []
  } catch (error) {
    console.error(`i18n:check: cannot read electron-builder.yml: ${error.message}`)
    recordFailure('Installer language drift')
    process.exitCode = 1
    return
  }

  const expected = registry.languages.map((language) => language.code)
  const missing = expected.filter((code) => !configured.includes(code))
  const extra = configured.filter((code) => !expected.includes(code))
  if (missing.length || extra.length) {
    if (missing.length) {
      console.error(`i18n:check: installerLanguages is missing: ${missing.join(', ')}`)
    }
    if (extra.length) {
      console.error(`i18n:check: installerLanguages has unregistered codes: ${extra.join(', ')}`)
    }
    recordFailure('Installer language drift', missing.length + extra.length)
    process.exitCode = 1
  }

  const nshPath = path.join(root, 'build', 'installer.nsh')
  let nsh
  try {
    nsh = fs.readFileSync(nshPath, 'utf8')
  } catch {
    return
  }

  const referenced = new Set(
    [...nsh.matchAll(/\$\((inst[A-Za-z0-9_]+)\)/g)].map((match) => match[1])
  )
  if (referenced.size === 0) return

  const nsisNames = new Set(registry.languages.map((language) => language.nsisLanguage))
  const configuredNames = configured.filter((code) => {
    const language = registry.languages.find((entry) => entry.code === code)
    return language && nsisNames.has(language.nsisLanguage)
  })
  if (configuredNames.length === 0) return

  const lcids = installerLcids(registry, electronBuilderLangs())
  const defined = new Map()
  for (const match of nsh.matchAll(/^\s*LangString\s+(inst[A-Za-z0-9_]+)\s+(\d+)\s/gm)) {
    const [, name, lcid] = match
    if (!defined.has(name)) defined.set(name, new Set())
    defined.get(name).add(lcid)
  }

  let failed = false
  for (const name of referenced) {
    const present = defined.get(name)
    if (!present) {
      console.error(`i18n:check: build/installer.nsh references \${${name}} but never defines it`)
      recordFailure('Installer string drift')
      failed = true
      continue
    }
    for (const code of configuredNames) {
      const lcid = lcids.get(code)
      if (!lcid) continue
      if (!present.has(lcid)) {
        console.error(`i18n:check: installer.nsh has no ${name} for ${code} (LCID ${lcid})`)
        recordFailure('Installer string drift')
        failed = true
      }
    }
  }
  if (failed) process.exitCode = 1
}

// Run only when invoked as a script: importing this file to test its helpers
// must not scan the tree, print anything or set an exit code.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`i18n:check: ${error.stack ?? error.message}`)
    process.exitCode = 1
  })
}
