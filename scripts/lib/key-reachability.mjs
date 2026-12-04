#!/usr/bin/env node
/**
 * Which catalog keys a source tree can reach.
 *
 * The unused-key check used to be a regex over the concatenated source. That is
 * enough for `t('a.b')`, but CyberFeeds also reads the catalog through typed
 * access, and every one of these is invisible to a plain scan:
 *
 *   const { t } = useTranslation()            t is the catalog root
 *   const t = catalog.mainProcess.tray        t is one subtree
 *   const labels = t.updater                  alias of an alias
 *   const errors = getTranslations(x).feedErrors
 *   pluralFamily(t.onboarding, 'add')         the base key arrives as a string
 *   t.githubStar[state]                       computed access picks any member
 *   t.about.version.replace('{v}', v)         the chain continues past the key
 *
 * A regex therefore either misses keys (false "dead") or, when loosened to
 * compensate, accepts any key whose last segment is a common word (false
 * "alive"). Both are wrong: the first blocks every pull request, the second
 * hides drift. This module parses each file and resolves the binding, so
 * neither has to happen.
 *
 * It is deliberately generous. Marking a live key as used only weakens the
 * check; the failure this guard exists to catch is the opposite one. Aliases are
 * tracked per file and never leak across files.
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

/** File extensions the scan reads. A `.d.ts` declares types, not usage. */
const SOURCE_EXTENSIONS = ['.ts', '.tsx']
/** Folders whose files never read the catalog. */
const SKIP_DIRS = new Set(['node_modules', 'locales', 'dist', 'out'])

/**
 * Flat `key -> value` map of a parsed catalog.
 *
 * Nested objects become dotted paths; plural families stay as flat suffixed keys
 * (`onboarding.add_one`), because that is how the catalogs store them.
 */
export function flattenCatalog(value, prefix = '', acc = new Map()) {
  for (const [key, child] of Object.entries(value)) {
    const full = prefix ? `${prefix}.${key}` : key
    if (child && typeof child === 'object') flattenCatalog(child, full, acc)
    else acc.set(full, String(child))
  }
  return acc
}

/** Every namespace a catalog key passes through, `''` (the root) included. */
export function catalogSubtrees(keys) {
  const subtrees = new Set([''])
  for (const key of keys) {
    const parts = key.split('.')
    for (let index = 1; index < parts.length; index++) {
      subtrees.add(parts.slice(0, index).join('.'))
    }
  }
  return subtrees
}

/** True when `key` lives under `prefix` or is `prefix` itself. */
export function within(key, prefix) {
  return prefix === '' || key === prefix || key.startsWith(`${prefix}.`)
}

/**
 * Resolve the catalog prefix an expression evaluates to, or `null` when it is
 * not a catalog binding. `aliases` maps a variable name to a prefix.
 *
 * `getTranslations(x)` and `useTranslation()` both yield the root; a trailing
 * `.a.b` narrows it. Parentheses are transparent.
 */
export function resolvePrefix(node, aliases, ts) {
  if (!node) return null
  if (ts.isParenthesizedExpression(node)) return resolvePrefix(node.expression, aliases, ts)
  if (ts.isIdentifier(node)) return aliases.has(node.text) ? aliases.get(node.text) : null
  if (ts.isCallExpression(node)) {
    // getTranslations(...) / useTranslation() hand back the whole catalog.
    const callee = node.expression
    if (
      ts.isIdentifier(callee) &&
      (callee.text === 'getTranslations' || callee.text === 'useTranslation')
    ) {
      return ''
    }
    return null
  }
  if (ts.isPropertyAccessExpression(node)) {
    const base = resolvePrefix(node.expression, aliases, ts)
    if (base === null) return null
    return base ? `${base}.${node.name.text}` : node.name.text
  }
  if (ts.isElementAccessExpression(node)) {
    // `translations[code]` is the catalog root; any other index is unknown, so
    // the caller keeps the whole base prefix and treats it as a subtree.
    const base = resolvePrefix(node.expression, aliases, ts)
    return base === '' ? '' : base
  }
  return null
}

/** Source files under `dir`, honouring the skip list. */
export function sourceFiles(dir) {
  const files = []
  const walk = (current) => {
    let entries
    try {
      entries = fs.readdirSync(current, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue
        walk(full)
      } else if (
        SOURCE_EXTENSIONS.some((extension) => entry.name.endsWith(extension)) &&
        !entry.name.endsWith('.d.ts') &&
        !entry.name.includes('.test.')
      ) {
        files.push(full)
      }
    }
  }
  walk(dir)
  return files
}

/**
 * Collect `name -> catalog prefix` bindings declared in one file.
 *
 * Three shapes matter: a plain initializer (`const t = getTranslations(lang).tray`),
 * a destructuring of the hook (`const { t: labels } = useTranslation()`), and a
 * parameter typed as the catalog (`function useX(t: TranslationCatalog)`), which
 * is how `useGitHubStar` receives it. Aliases chain, so the pass repeats until
 * it stops growing.
 */
export function collectAliases(sourceFile, ts) {
  const aliases = new Map([['catalog', '']])
  const declarations = []
  const annotated = []
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.initializer) declarations.push(node)
    if (ts.isParameter(node) && node.type && ts.isIdentifier(node.name)) annotated.push(node)
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)

  // A parameter typed `TranslationCatalog` is the root; `TranslationCatalog['x']`
  // is that subtree. A local alias of the type (`Catalog`) is followed through
  // the file's own import, so the name does not have to match.
  const catalogTypeNames = new Set(['TranslationCatalog'])
  for (const match of sourceFile.text.matchAll(
    /import\s+type\s*\{([^}]*)\}\s*from\s*['"][^'"]*translations['"]/g
  )) {
    for (const part of match[1].split(',')) {
      const [original, local] = part.trim().split(/\s+as\s+/)
      if (original?.trim() === 'TranslationCatalog' && local) catalogTypeNames.add(local.trim())
    }
  }
  const prefixFromType = (typeNode) => {
    if (!ts.isTypeReferenceNode(typeNode)) return null
    if (!ts.isIdentifier(typeNode.typeName) || !catalogTypeNames.has(typeNode.typeName.text)) {
      return null
    }
    const argument = typeNode.typeArguments?.[0]
    if (!argument) return ''
    if (ts.isLiteralTypeNode(argument) && ts.isStringLiteral(argument.literal)) {
      return argument.literal.text
    }
    return ''
  }
  for (const parameter of annotated) {
    const prefix = prefixFromType(parameter.type)
    if (prefix === null) continue
    if (!aliases.has(parameter.name.text)) aliases.set(parameter.name.text, prefix)
  }

  let changed = true
  let rounds = 0
  while (changed && rounds++ < 20) {
    changed = false
    for (const declaration of declarations) {
      const { name, initializer } = declaration
      if (ts.isIdentifier(name)) {
        if (aliases.has(name.text)) continue
        const fromType = declaration.type ? prefixFromType(declaration.type) : null
        const prefix = fromType ?? resolvePrefix(initializer, aliases, ts)
        if (prefix === null) continue
        aliases.set(name.text, prefix)
        changed = true
        continue
      }
      if (ts.isObjectBindingPattern(name) && ts.isCallExpression(initializer)) {
        const callee = initializer.expression
        if (!ts.isIdentifier(callee) || callee.text !== 'useTranslation') continue
        for (const element of name.elements) {
          // `{ t }` binds the root under its own name; `{ t: labels }` renames it.
          const property = element.propertyName ?? element.name
          if (!ts.isIdentifier(property) || property.text !== 't') continue
          if (!ts.isIdentifier(element.name)) continue
          if (aliases.has(element.name.text)) continue
          aliases.set(element.name.text, '')
          changed = true
        }
      }
    }
  }
  // `catalog` is only a seed; if the file never binds it, it must not resolve.
  if (!/\bcatalog\b/.test(sourceFile.text)) aliases.delete('catalog')
  return aliases
}

/**
 * Mark every key `used` can reach from one file.
 *
 * `mark(prefix)` adds the exact key or the whole subtree. A chain marks each
 * exact key it passes through, and marks a subtree only when the chain ends on
 * one: `t.about.version.replace(...)` marks `about.version` without excusing
 * every other key under `about`.
 */
export function markFile(file, { keys, subtrees, used, ts }) {
  const sourceFile = ts.createSourceFile(
    file,
    fs.readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  )
  const aliases = collectAliases(sourceFile, ts)

  const markExact = (key) => {
    if (keys.has(key)) used.add(key)
  }
  const markSubtree = (prefix) => {
    for (const key of keys.keys()) if (within(key, prefix)) used.add(key)
  }

  /** Apply one property-access chain rooted at `node`. */
  const applyChain = (names, root) => {
    const base = resolvePrefix(root, aliases, ts)
    if (base === null) return
    // A chain that starts at a subtree alias or at the catalog root.
    let prefix = base
    for (const name of names) {
      prefix = prefix ? `${prefix}.${name}` : name
      markExact(prefix)
    }
    // Only the complete chain may excuse a subtree, never an intermediate step.
    if (subtrees.has(prefix)) markSubtree(prefix)
  }

  const visit = (node) => {
    // Maximal property-access chains only: walking every nested node would
    // re-mark the same prefix and lose the "complete chain" distinction.
    if (ts.isPropertyAccessExpression(node) && !ts.isPropertyAccessExpression(node.parent)) {
      const names = []
      let current = node
      while (ts.isPropertyAccessExpression(current)) {
        names.unshift(current.name.text)
        current = current.expression
      }
      applyChain(names, current)
    }

    // `pluralFamily(t.onboarding, 'add')`: the base key arrives as a string and
    // the helper appends `_one` / `_other`, so the family is what is reached.
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      if (node.expression.text === 'pluralFamily' && node.arguments.length >= 2) {
        const [family, name] = node.arguments
        const base = resolvePrefix(family, aliases, ts)
        if (base !== null && ts.isStringLiteral(name)) {
          const prefix = base ? `${base}.${name.text}` : name.text
          if (subtrees.has(prefix)) markSubtree(prefix)
          markExact(prefix)
        }
      }
    }

    // `t.githubStar[state]`: any member of that subtree can render, so the whole
    // namespace is reachable. A computed key cannot be enumerated.
    if (ts.isElementAccessExpression(node)) {
      const base = resolvePrefix(node.expression, aliases, ts)
      if (base !== null && subtrees.has(base)) markSubtree(base)
    }

    // Runtime-built keys: `${t.settings.theme}Desc` and `t.settings.` + name.
    if (ts.isTemplateExpression(node)) {
      const head = node.head.text
      const match = head.match(/([A-Za-z][\w.]*)$/)
      if (match) {
        for (const key of keys.keys()) if (within(key, match[1])) used.add(key)
      }
    }
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.PlusToken &&
      ts.isStringLiteral(node.left)
    ) {
      const prefix = node.left.text
      for (const key of keys.keys()) if (within(key, prefix)) used.add(key)
    }

    ts.forEachChild(node, visit)
  }
  visit(sourceFile)

  // A string literal that spells a full key is a reference in its own right:
  // data tables and test fixtures pass keys around as plain strings.
  for (const match of sourceFile.text.matchAll(/(['"`])([A-Za-z][\w.]*)\1/g)) {
    markExact(match[2])
  }

  return used
}

/**
 * Keys in `catalog` that no file under `sourceDir` can reach.
 *
 * `allow` holds keys excused on purpose, each with a reason; the caller decides
 * whether an entry without one is an error.
 */
export function findUnreachableKeys({ root, catalog, allow = new Map(), ts }) {
  const keys = flattenCatalog(catalog)
  const subtrees = catalogSubtrees(keys.keys())
  const files = sourceFiles(path.join(root, 'src'))
  if (files.length === 0) {
    throw new Error('no source file under src; the reachability scan would check nothing')
  }

  const used = new Set()
  for (const file of files) {
    markFile(file, { keys, subtrees, used, ts })
  }

  const unreachable = []
  for (const key of keys.keys()) {
    if (used.has(key)) continue
    if (allow.has(key)) continue
    // A plural family is reached through its base (`add` covers `add_one`).
    const base = key.replace(/_(zero|one|two|few|many|other)$/, '')
    if (base !== key && used.has(base)) continue
    unreachable.push(key)
  }
  return { unreachable: unreachable.sort(), used, files: files.length, keys }
}

/**
 * Read `scripts/unused-keys.json`.
 *
 * Every entry needs a reason: an unexplained exception is how a guard rots, and
 * the file is the only place a reviewer can see why a key stayed.
 */
export function readAllowList(root) {
  const file = path.join(root, 'scripts', 'unused-keys.json')
  if (!fs.existsSync(file)) return { allow: new Map(), problems: [] }
  let parsed
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    return { allow: new Map(), problems: [`unused-keys.json is not valid JSON: ${error.message}`] }
  }
  const entries = parsed?.allowUnusedKeys
  if (!Array.isArray(entries)) {
    return { allow: new Map(), problems: ['unused-keys.json has no allowUnusedKeys array'] }
  }
  const allow = new Map()
  const problems = []
  for (const entry of entries) {
    const key = typeof entry === 'string' ? entry : entry?.key
    const reason = typeof entry === 'string' ? '' : String(entry?.reason ?? '').trim()
    if (!key) {
      problems.push('unused-keys.json has an entry without a key')
      continue
    }
    if (!reason) problems.push(`${key} is allowed without a reason`)
    allow.set(key, reason)
  }
  return { allow, problems }
}

export function loadTypeScript(root) {
  return require(path.join(root, 'node_modules', 'typescript'))
}
