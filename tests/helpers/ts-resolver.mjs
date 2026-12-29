// Test helper: resolves imports the way the Vite bundler does for the app.
//
// - Extensionless relative imports map to their TypeScript file (or folder
//   index), which Node cannot do on its own.
// - The `@shared/*` alias maps to `src/shared/*`.
// - Modules that import JSON catalogs get fs-backed stubs, which Node cannot
//   load without an import attribute.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import ts from 'typescript'

const root = fileURLToPath(new URL('../../', import.meta.url))

const STUBS = new Map([
  ['@shared/translations', 'tests/helpers/stubs/translations.mjs'],
  ['@shared/languages', 'tests/helpers/stubs/languages.mjs']
])

function stubFor(specifier, parentURL) {
  const direct = STUBS.get(specifier)
  if (direct) return direct
  if (parentURL?.includes('/src/shared/') && specifier === './languages') {
    return 'tests/helpers/stubs/languages.mjs'
  }
  if (parentURL?.includes('/src/shared/') && specifier === './translations') {
    return 'tests/helpers/stubs/translations.mjs'
  }
  return undefined
}

const CANDIDATES = ['.ts', '.tsx', '.js', '/index.ts', '/index.tsx', '/index.js']

export async function resolve(specifier, context, nextResolve) {
  const stub = stubFor(specifier, context.parentURL)
  if (stub) {
    return { url: pathToFileURL(path.join(root, stub)).href, shortCircuit: true }
  }

  try {
    return await nextResolve(specifier, context)
  } catch (error) {
    let base
    if (specifier.startsWith('@shared/')) {
      base = path.join(root, 'src', 'shared', specifier.slice('@shared/'.length))
    } else if (specifier.startsWith('.')) {
      base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier)
    } else {
      throw error
    }

    for (const extension of CANDIDATES) {
      const candidate = base + extension
      if (fs.existsSync(candidate)) {
        return { url: pathToFileURL(candidate).href, shortCircuit: true }
      }
    }
    throw error
  }
}

// Node strips types from .ts but cannot parse JSX, so .tsx modules are
// transpiled with the TypeScript compiler before they reach the loader.
export async function load(url, context, nextLoad) {
  if (url.endsWith('.tsx')) {
    const source = fs.readFileSync(fileURLToPath(url), 'utf8')
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022
      },
      fileName: fileURLToPath(url)
    })
    return { format: 'module', source: outputText, shortCircuit: true }
  }
  return nextLoad(url, context)
}
