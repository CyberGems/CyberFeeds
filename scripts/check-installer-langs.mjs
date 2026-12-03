#!/usr/bin/env node
/**
 * Installer guard: keep `installerLanguages` and the NSIS strings aligned.
 *
 * electron-builder compiles the installer with every configured language loaded
 * and always passes `-WX` to makensis. A `LangString` that is missing for one of
 * those language table IDs is only a warning there, so makensis turns it into an
 * abort: the build fails late, after packaging. This check catches it up front.
 *
 * It verifies:
 *  - every `$(inst*)` message referenced by build/installer.nsh is defined
 *  - each message covers exactly the LCIDs derived from `installerLanguages`
 *  - no LangString exists for a language the installer does not load
 *  - each configured code is one this project ships and electron-builder can name
 *
 * The LCID for each code comes from electron-builder's own tables, so a change in
 * how it normalizes a code cannot silently desynchronize this check. The shipped
 * codes come from `src/shared/languages.json`, the same file the app reads.
 *
 * Usage: npm run installer:check
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

function electronBuilderLanguages() {
  try {
    return require('app-builder-lib/out/util/langs')
  } catch (error) {
    console.error('installer:check needs app-builder-lib installed (npm install)')
    throw error
  }
}

/**
 * Resolve configured codes into the LCIDs the installer loads.
 * `langs` is electron-builder's module, injected so tests can use real tables.
 */
export function resolveLanguages(configured, shippedCodes, langs) {
  const problems = []
  const resolved = new Map()
  const shipped = new Set(shippedCodes)
  for (const code of configured) {
    if (!shipped.has(code)) {
      problems.push(
        `installerLanguages: "${code}" is not a shipped UI language (${shippedCodes.join(', ')})`
      )
      continue
    }
    // Codes may arrive regional ("pt-BR"); electron-builder normalizes them.
    const withRegion = langs.toLangWithRegion(String(code).replace('-', '_'))
    const lcid = langs.lcid[withRegion]
    if (lcid == null) {
      problems.push(
        `installerLanguages: electron-builder has no LCID for "${code}" (${withRegion})`
      )
      continue
    }
    // `createAddLangsMacro` maps pt_BR to PortugueseBR and es_ES to
    // SpanishInternational; every other code needs a name in its table.
    if (langs.langIdToName[code] == null && code !== 'pt' && code !== 'es') {
      problems.push(`installerLanguages: NSIS has no language name for "${code}"`)
      continue
    }
    resolved.set(code, { lcid: String(lcid), withRegion })
  }
  return { problems, resolved }
}

/**
 * Cross-check the `$(inst*)` messages and LangString entries in an NSIS script.
 *
 * This project's installer reuses electron-builder's assisted wizard, whose every
 * page (welcome, directory, install, finish) is already localized for each
 * `installerLanguages` entry. Custom LangStrings are only needed once
 * `installer.nsh` adds a page or a control of its own, so a script with no
 * `$(inst*)` reference is a valid state, not a failure: it means nothing in the
 * installer has text outside electron-builder's translated tables. The moment a
 * custom message appears, every configured language must define it.
 */
export function checkScript(nsh, expectedLcids) {
  const problems = []

  const referenced = new Set([...nsh.matchAll(/\$\((inst[A-Za-z0-9_]+)\)/g)].map((m) => m[1]))

  const defined = new Map()
  for (const match of nsh.matchAll(/^\s*LangString\s+(inst[A-Za-z0-9_]+)\s+(\d+)\s/gm)) {
    const [, name, lcid] = match
    if (!defined.has(name)) defined.set(name, new Set())
    defined.get(name).add(lcid)
  }

  for (const name of referenced) {
    const lcids = defined.get(name)
    if (!lcids) {
      problems.push(`build/installer.nsh: ${name} is referenced but never defined`)
      continue
    }
    for (const [lcid, withRegion] of expectedLcids) {
      if (!lcids.has(lcid)) {
        problems.push(
          `build/installer.nsh: ${name} has no ${withRegion} translation (LCID ${lcid})`
        )
      }
    }
    for (const lcid of lcids) {
      if (!expectedLcids.has(lcid)) {
        problems.push(
          `build/installer.nsh: ${name} defines LCID ${lcid}, which installerLanguages does not load`
        )
      }
    }
  }

  for (const name of defined.keys()) {
    if (!referenced.has(name)) {
      problems.push(`build/installer.nsh: ${name} is defined but never referenced`)
      continue
    }
    // A duplicated LangString for the same LCID is a silent edit conflict.
    const pattern = new RegExp(`^\\s*LangString\\s+${name}\\s+(\\d+)\\s`, 'gm')
    const seen = new Set()
    for (const match of nsh.matchAll(pattern)) {
      if (seen.has(match[1])) {
        problems.push(`build/installer.nsh: ${name} is defined twice for LCID ${match[1]}`)
      }
      seen.add(match[1])
    }
  }

  return problems
}

/** Full analysis over in-memory inputs; used by the CLI and the tests. */
export function analyze({ configured, shippedCodes, nsh, langs, displayLanguageSelector = true }) {
  const { problems, resolved } = resolveLanguages(configured, shippedCodes, langs)
  const expectedLcids = new Map(
    [...resolved.values()].map((entry) => [entry.lcid, entry.withRegion])
  )
  // The languages are compiled in either way, but without the selector the
  // wizard silently takes the Windows language and the user never gets to pick
  // one. electron-builder defaults it to off, so losing this line is silent.
  if (!displayLanguageSelector) {
    problems.push(
      'electron-builder.yml: displayLanguageSelector must be true, or the shipped languages are never offered'
    )
  }
  return { problems: problems.concat(checkScript(nsh, expectedLcids)), resolved, expectedLcids }
}

function configuredLanguages() {
  const config = fs.readFileSync(path.join(root, 'electron-builder.yml'), 'utf8')
  const match = config.match(/^\s{2}installerLanguages:\s*\n((?:\s*-\s*\S+\n)+)/m)
  const configured = match
    ? match[1]
        .split('\n')
        .map((line) => line.replace(/^\s*-\s*/, '').trim())
        .filter(Boolean)
    : []
  if (configured.length === 0) {
    throw new Error('electron-builder.yml: nsis.installerLanguages is missing or empty')
  }
  // The languages are compiled in either way, but without the selector the
  // wizard silently takes the Windows language and the user never gets to pick
  // one. electron-builder defaults it to off, so losing this line is silent.
  const displayLanguageSelector = /^\s{2}displayLanguageSelector:\s*true\s*$/m.test(config)
  return { configured, displayLanguageSelector }
}

function main() {
  const registry = JSON.parse(
    fs.readFileSync(path.join(root, 'src', 'shared', 'languages.json'), 'utf8')
  )
  const { configured, displayLanguageSelector } = configuredLanguages()
  const { problems, resolved, expectedLcids } = analyze({
    configured,
    shippedCodes: registry.languages.map((language) => language.code),
    nsh: fs.readFileSync(path.join(root, 'build', 'installer.nsh'), 'utf8'),
    langs: electronBuilderLanguages(),
    displayLanguageSelector
  })

  if (problems.length) {
    console.error(`installer:check failed with ${problems.length} problem(s):`)
    for (const problem of problems) console.error(`  - ${problem}`)
    process.exitCode = 1
    return
  }

  const described = [...expectedLcids.entries()]
    .map(([lcid, withRegion]) => `${withRegion} (${lcid})`)
    .join(', ')
  console.log(`installer:check passed (${resolved.size} languages: ${described})`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
