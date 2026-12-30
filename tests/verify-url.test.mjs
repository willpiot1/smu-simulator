import test from 'node:test'
import assert from 'node:assert/strict'
import { joinUrl } from '../scripts/verify-url.mjs'

test('Free Roam capture keeps the same origin and a single slash before the Dallas Hall hash', () => {
  const base = 'http://127.0.0.1:8100/'
  assert.equal(joinUrl(base, '/#dallas-hall'), base + '#dallas-hall')
  assert.equal(joinUrl(base + 'preview/', '//#quad'), base + 'preview/#quad')
  assert.throws(() => joinUrl(base, 'https://example.org/#quad'), /relative/)
})
