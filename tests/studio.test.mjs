import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, realpathSync } from 'node:fs'
import { joinUrl } from '../scripts/verify-url.mjs'

const budget = JSON.parse(readFileSync(new URL('../verify.budget.json', import.meta.url)))

test('the capture route is an existing Free Roam destination', () => {
  const url = joinUrl('http://127.0.0.1:8080/smu/', '/#' + budget.capture.view)
  assert.equal(url, 'http://127.0.0.1:8080/smu/#dallas-hall')
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')
  assert.match(main, /'#dallas-hall'\s*:\s*\[\s*'Dallas Hall'/)
})

test('agent discovery resolves to the three canonical skills', () => {
  for (const name of ['design-principles', 'project-goals', 'empirical-research']) {
    const canonical = realpathSync(new URL('../skills/' + name + '/SKILL.md', import.meta.url))
    for (const host of ['.agents', '.claude']) {
      const link = new URL('../' + host + '/skills/' + name + '/SKILL.md', import.meta.url)
      assert.equal(realpathSync(link), canonical)
    }
  }
})

test('Neon uses the studio visual thresholds and weights', () => {
  const { categories, minScore, minCategoryFraction, maxDrop } = budget.visual
  assert.deepEqual(categories, {lighting:25, surfaces:20, atmosphere:15, themeDetail:25, portraitMobile:15})
  assert.deepEqual([minScore, minCategoryFraction, maxDrop], [85, 0.6, 3])
})
