import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isAllowedEmbedUrl } from '../src/renderer/src/lib/embed-hosts.ts'

test('allows https embeds from known player hosts', () => {
  assert.equal(isAllowedEmbedUrl('https://www.youtube.com/embed/abc'), true)
  assert.equal(isAllowedEmbedUrl('https://www.youtube-nocookie.com/embed/abc'), true)
  assert.equal(isAllowedEmbedUrl('https://player.vimeo.com/video/123'), true)
  assert.equal(isAllowedEmbedUrl('https://player.twitch.tv/?channel=x'), true)
  assert.equal(isAllowedEmbedUrl('https://cdn.jwplayer.com/players/abc.html'), true)
})

test('rejects plain http', () => {
  assert.equal(isAllowedEmbedUrl('http://www.youtube.com/embed/abc'), false)
})

test('rejects relative urls that would resolve against the renderer', () => {
  assert.equal(isAllowedEmbedUrl('/embed/abc'), false)
  assert.equal(isAllowedEmbedUrl('//www.youtube.com/embed/abc'), false)
  assert.equal(isAllowedEmbedUrl(''), false)
})

test('rejects lookalike hosts', () => {
  assert.equal(isAllowedEmbedUrl('https://notyoutube.com/embed/abc'), false)
  assert.equal(isAllowedEmbedUrl('https://youtube.com.evil.example/embed/abc'), false)
  assert.equal(isAllowedEmbedUrl('https://evil.example/?next=youtube.com'), false)
})

test('rejects non-http schemes', () => {
  assert.equal(isAllowedEmbedUrl('data:text/html,<h1>x</h1>'), false)
  assert.equal(isAllowedEmbedUrl('javascript:alert(1)'), false)
})
