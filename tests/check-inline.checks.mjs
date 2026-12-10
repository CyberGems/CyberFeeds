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
  const { problems, checked } = scan('<button title="Open settings" />')
  assert.equal(checked, 1)
  assert.deepEqual(problems, ['sample.tsx:1  title="Open settings"'])
})

test('flags single-quoted inline text', () => {
  const { problems } = scan("<button aria-label='Close' />")
  assert.deepEqual(problems, ['sample.tsx:1  aria-label="Close"'])
})

test('flags a string literal inside a JSX expression', () => {
  const { problems } = scan("<input placeholder={'Search feeds'} />")
  assert.deepEqual(problems, ['sample.tsx:1  placeholder="Search feeds"'])
  assert.deepEqual(scan('<img alt={"Cover image"} />').problems, [
    'sample.tsx:1  alt="Cover image"'
  ])
})

test('flags a template literal without interpolation', () => {
  assert.deepEqual(scan('<div title={`Static text`} />').problems, [
    'sample.tsx:1  title="Static text"'
  ])
})

test('allows catalog expressions, interpolated templates, brands and symbols', () => {
  const source = [
    '<button title={t.articleList.refreshFeed} />',
    '<div title={`${count} items`} />',
    '<img alt="" />',
    '<img alt="CyberFeeds Logo" />',
    '<span aria-label="→" />',
    '<button aria-label={condition ? t.a : t.b} />'
  ].join('\n')
  const { problems } = scan(source)
  assert.deepEqual(problems, [])
})

test('ignores comments', () => {
  assert.deepEqual(scan('// title="Not real"\n* aria-label="Nor this"').problems, [])
})

test('reports the line number of each problem', () => {
  const source = ['const a = 1', '<button title="One" />', '<button title="Two" />'].join('\n')
  assert.deepEqual(scan(source).problems, [
    'sample.tsx:2  title="One"',
    'sample.tsx:3  title="Two"'
  ])
})
