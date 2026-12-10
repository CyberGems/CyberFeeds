#!/usr/bin/env node
/**
 * Tests for the inline-string scanner.
 *
 * The guard exports findInlineStrings, so these assertions cover every value
 * form it accepts or rejects without scanning the tree.
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import { findInlineStrings } from '../scripts/check-inline-strings.mjs'

const scan = (source) => findInlineStrings(source, 'sample.tsx')

test('flags double-quoted inline text', () => {
  const { problems, checked } = scan('const el = <button title="Open settings" />')
  assert.equal(checked, 1)
  assert.deepEqual(problems, ['sample.tsx:1  title="Open settings"'])
})

test('flags single-quoted inline text', () => {
  const { problems } = scan("const el = <button aria-label='Close' />")
  assert.deepEqual(problems, ['sample.tsx:1  aria-label="Close"'])
})

test('flags a string literal inside a JSX expression', () => {
  assert.deepEqual(scan("const el = <input placeholder={'Search feeds'} />").problems, [
    'sample.tsx:1  placeholder="Search feeds"'
  ])
  assert.deepEqual(scan('const el = <img alt={"Cover image"} />').problems, [
    'sample.tsx:1  alt="Cover image"'
  ])
})

test('flags a template literal without interpolation', () => {
  assert.deepEqual(scan('const el = <div title={`Static text`} />').problems, [
    'sample.tsx:1  title="Static text"'
  ])
})

test('flags every literal of a ternary', () => {
  assert.deepEqual(scan("const el = <div title={open ? 'Open' : 'Close'} />").problems, [
    'sample.tsx:1  title="Open"',
    'sample.tsx:1  title="Close"'
  ])
})

test('sees attributes split across lines', () => {
  const source = ['const el = (', '  <div', '    title="Multi line"', '  />', ')'].join('\n')
  assert.deepEqual(scan(source).problems, ['sample.tsx:3  title="Multi line"'])
})

test('allows catalog expressions, interpolated templates, brands and symbols', () => {
  const source = [
    'const a = <button title={t.articleList.refreshFeed} />',
    'const b = <div title={`${count} items`} />',
    'const c = <img alt="" />',
    'const d = <img alt="CyberFeeds Logo" />',
    'const e = <span aria-label="→" />',
    'const f = <button aria-label={condition ? t.a : t.b} />',
    "const g = <button aria-label={t('some.key')} />"
  ].join('\n')
  assert.deepEqual(scan(source).problems, [])
})

test('ignores comments', () => {
  const source = [
    '/* const x = <a title="Not real" /> */',
    '// const y = <a alt="Nor this" />'
  ].join('\n')
  assert.deepEqual(scan(source).problems, [])
})

test('reports the line number of each problem', () => {
  const source = [
    'const a = 1',
    'const b = <button title="One" />',
    'const c = <button title="Two" />'
  ].join('\n')
  assert.deepEqual(scan(source).problems, [
    'sample.tsx:2  title="One"',
    'sample.tsx:3  title="Two"'
  ])
})
