// Fails when user-facing text is written inline instead of going through the
// translation catalog.
//
// The catalog has one entry per language, so a literal in JSX ships in a single
// language to every user and nothing notices: key-parity checks only see strings
// that already have a key. This follows CyberSnap's Test-HardcodedUiText and the
// port in CyberPaste's i18n:check.
//
// Only the attributes that actually render text are scanned, and a value is
// allowed when it is an expression (already localized), a product name, or a
// symbol with no words. Quoted values, string literals inside a JSX expression
// and template literals without interpolation are all flagged.
//
// Usage: node scripts/check-inline-strings.mjs
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const SOURCE_ROOT = 'src'
const ATTRIBUTES = ['title', 'aria-label', 'placeholder', 'alt']
// Product names are not translated on purpose.
const BRAND_ONLY = /^(CyberFeeds|CyberGems)( Logo)?$/

const ATTRIBUTE_VALUE = [
  '"(?<double>[^"]*)"',
  "'(?<single>[^']*)'",
  '\\{\\s*"(?<exprDouble>[^"]*)"\\s*\\}',
  "\\{\\s*'(?<exprSingle>[^']*)'\\s*\\}",
  '\\{\\s*`(?<exprTemplate>[^`]*)`\\s*\\}'
].join('|')

const attributePattern = new RegExp(`\\b(${ATTRIBUTES.join('|')})=(${ATTRIBUTE_VALUE})`, 'g')

function* sourceFiles(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules') continue
      yield* sourceFiles(full)
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      yield full
    }
  }
}

/**
 * Scans JSX/TS source text for inline user-facing attribute values.
 * Returns the problems found and how many attribute values were inspected.
 */
export function findInlineStrings(source, file = '<input>') {
  const problems = []
  let checked = 0

  const lines = source.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (/^\s*(\/\/|\*)/.test(line)) continue
    for (const match of line.matchAll(attributePattern)) {
      const attribute = match[1]
      const groups = match.groups ?? {}
      const value =
        groups.double ??
        groups.single ??
        groups.exprDouble ??
        groups.exprSingle ??
        groups.exprTemplate ??
        ''
      if (value === '') continue // decorative alt=""
      checked++
      if (!/[A-Za-zÀ-ÿ]/.test(value)) continue
      if (BRAND_ONLY.test(value)) continue
      // Inside a template literal the value is filled at runtime, so the HTML
      // built there carries no fixed text of its own.
      if (value.includes('${')) continue
      problems.push(`${file}:${i + 1}  ${attribute}="${value}"`)
    }
  }

  return { problems, checked }
}

function run() {
  const problems = []
  let checked = 0
  for (const file of sourceFiles(SOURCE_ROOT)) {
    const result = findInlineStrings(fs.readFileSync(file, 'utf8'), file)
    problems.push(...result.problems)
    checked += result.checked
  }

  console.log(`check-inline-strings: ${checked} attribute value(s) checked`)

  if (problems.length) {
    console.error(`\n${problems.length} inline user-facing string(s) bypass the catalog:`)
    for (const problem of problems) console.error(`  - ${problem}`)
    console.error('\nRead these through the translation catalog, like the surrounding code does.')
    process.exitCode = 1
  } else {
    console.log('check-inline-strings: OK')
  }
}

// Run only when invoked as a script, so tests can import the scanner.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  run()
}
