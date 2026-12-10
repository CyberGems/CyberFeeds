// Fails when user-facing text is written inline instead of going through the
// translation catalog.
//
// The catalog has one entry per language, so a literal in JSX ships in a single
// language to every user and nothing notices: key-parity checks only see strings
// that already have a key. This follows CyberSnap's Test-HardcodedUiText and the
// port in CyberPaste's i18n:check.
//
// The source is parsed with the TypeScript compiler API, so every text-bearing
// attribute is seen whatever its quoting, line breaks or surrounding expression:
// a value is flagged when it is a quoted string, a template without
// interpolation, or a string literal inside the attribute's expression. Values
// coming from the catalog (t.… or t('…')), interpolated templates, product
// names and symbols are allowed.
//
// Usage: node scripts/check-inline-strings.mjs
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import ts from 'typescript'

const SOURCE_ROOT = 'src'
const ATTRIBUTES = new Set(['title', 'aria-label', 'placeholder', 'alt'])
// Product names are not translated on purpose.
const BRAND_ONLY = /^(CyberFeeds|CyberGems)( Logo)?$/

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

/** Every fixed text an attribute can render. */
function attributeTexts(initializer) {
  if (!initializer) return []
  if (ts.isStringLiteral(initializer) || ts.isNoSubstitutionTemplateLiteral(initializer)) {
    return [initializer.text]
  }
  if (!ts.isJsxExpression(initializer) || !initializer.expression) return []

  const texts = []
  const walk = (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      texts.push(node.text)
      return
    }
    // An interpolated template is filled at runtime.
    if (ts.isTemplateExpression(node)) return
    // Call arguments are catalog keys or other runtime text, not inline UI text.
    if (ts.isCallExpression(node)) return
    ts.forEachChild(node, walk)
  }
  walk(initializer.expression)
  return texts
}

/**
 * Scans JSX/TS source text for inline user-facing attribute values.
 * Returns the problems found and how many attribute values were inspected.
 */
export function findInlineStrings(source, file = '<input>') {
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind)

  const problems = []
  let checked = 0
  const visit = (node) => {
    if (ts.isJsxAttribute(node) && ATTRIBUTES.has(node.name.getText(sourceFile))) {
      const attribute = node.name.getText(sourceFile)
      for (const value of attributeTexts(node.initializer)) {
        if (value === '') continue // decorative alt=""
        checked++
        if (!/[A-Za-zÀ-ÿ]/.test(value)) continue
        if (BRAND_ONLY.test(value)) continue
        const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
        problems.push(`${file}:${line}  ${attribute}="${value.replace(/\s+/g, ' ')}"`)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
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
