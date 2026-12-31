import { defineConfig } from 'eslint/config'
import tseslint from '@electron-toolkit/eslint-config-ts'
import eslintConfigPrettier from '@electron-toolkit/eslint-config-prettier'
import eslintPluginReact from 'eslint-plugin-react'
import eslintPluginReactHooks from 'eslint-plugin-react-hooks'
import eslintPluginReactRefresh from 'eslint-plugin-react-refresh'

export default defineConfig(
  // `artifacts/` is local scratch that never ships and must not be modified by
  // tooling; `scratch/` is the gitignored working directory. Neither belongs in
  // a lint run that CI has to pass.
  { ignores: ['**/node_modules', '**/dist', '**/out', 'artifacts/**', 'scratch/**'] },
  tseslint.configs.recommended,
  eslintPluginReact.configs.flat.recommended,
  eslintPluginReact.configs.flat['jsx-runtime'],
  {
    settings: {
      react: {
        version: 'detect'
      }
    }
  },
  {
    files: ['**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': eslintPluginReactHooks,
      'react-refresh': eslintPluginReactRefresh
    },
    rules: {
      ...eslintPluginReactHooks.configs.recommended.rules,
      ...eslintPluginReactRefresh.configs.vite.rules
    }
  },
  // An underscore prefix marks a parameter kept for signature compatibility, the
  // convention this codebase already uses in several call sites.
  {
    files: ['**/*.{ts,tsx,mjs}'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }
      ]
    }
  },
  // Node scripts: the TypeScript-only rules (explicit return types, no `any`)
  // do not apply to plain .mjs helpers that are never typechecked. The `.mjs`
  // test files are in the same position: node:test calls them, tsc never sees
  // them, and a return annotation on a temp-tree helper adds nothing.
  // `theme-boot.js` is plain browser JS loaded before any module and is not in
  // any tsconfig either, so it shares the same exemption.
  {
    files: [
      'scripts/**/*.mjs',
      '.github/scripts/**/*.mjs',
      'tests/**/*.mjs',
      'test-results/**/*.mjs',
      'src/renderer/theme-boot.js'
    ],
    rules: {
      '@typescript-eslint/explicit-function-return-type': 'off'
    }
  },
  // Feed parsing reads third-party payloads with no schema: Reddit JSON and
  // RSS/Atom items arrive with optional, arbitrarily nested fields. Typing them
  // precisely would mean inventing shapes the sources do not guarantee, so the
  // `any` is deliberate and confined to the files that parse them. Everything
  // downstream of this boundary is typed.
  {
    files: [
      'src/main/feed-parse.ts',
      'src/main/feed-parse-shared.ts',
      'src/main/workers/feed-fetcher.worker.ts',
      'src/main/workers/content-extractor.worker.ts',
      'src/shared/youtube.ts'
    ],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off'
    }
  },
  eslintConfigPrettier
)
