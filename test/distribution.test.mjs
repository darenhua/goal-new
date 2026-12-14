import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { replay, restore } from '../lib/core.mjs'
import { summary, tree } from '../lib/views.mjs'
import { fromTrace } from '../local/store.mjs'

const read = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8')
test('replay steps advance and select only Problems and Bets available at that point', () => {
  for (const file of readdirSync(new URL('../examples/', import.meta.url))) {
    fromTrace(JSON.parse(read('examples/' + file)))
  }
  const doc = JSON.parse(read('examples/journey-live.json'))
  const [first, second] = doc.marks
  for (const marks of [
    [first, first],
    [second, first],
    [{ ...first, version: 1, problem: 'menu-child0', bet: null }],
    [{ ...first, bet: 'new-menu' }],
    [{ ...first, version: 39, bet: 'renamed-key', problem: 'app' }],
  ]) {
    assert.throws(() => fromTrace({ ...doc, marks }), /checkpoint/i)
  }
})
test('the original design documents retain the supplied bytes', () => {
  const hashes = {
    'Realizing-Intent.md': '9af9febe3273cac0581be8032da53f34a1c0e95a60eb2d36ad991c90584091d6',
    'recursive_scientific_engineering_functional_core_v0.8.md':
      '1983ba2b678f6b1e3998b7a989904debaf3fe0a3898fa3b0dae7cfbb45301dd4',
    'recursive_scientific_engineering_spec_v0.8.md':
      'd5c6ad9099b83ea53e9c3dddece36b0eeaa748d34508240470a5b0ce550be3f2',
  }
  for (const [file, hash] of Object.entries(hashes))
    assert.equal(
      createHash('sha256')
        .update(read('docs/source/' + file))
        .digest('hex'),
      hash,
    )
})
test('the four captured manual browser exports round-trip and retain their head and scope counts', () => {
  for (const [name, version, advances, essential] of [
    ['A', 11, 2, 1],
    ['B', 40, 1, 4],
    ['C', 57, 2, 4],
    ['D', 14, 1, 1],
  ]) {
    const { commands } = JSON.parse(read('evidence/manual/' + name + '.json'))
    const s = replay(commands)
    assert.deepEqual(restore(s), s)
    assert.equal(s.version, version)
    assert.equal(summary(s).improvements, advances)
    assert.equal(tree(s, 'essential').length, essential)
    assert.equal(summary(s).openFeedback, 0)
    assert.deepEqual(summary(s).stale, [])
  }
})
test('the guide links resolve to kit content', () => {
  const base = new URL('../docs/', import.meta.url)
  const docs = [
    'README.md',
    ...readdirSync(base)
      .filter((x) => x.endsWith('.md'))
      .map((x) => 'docs/' + x),
  ]
  for (const file of docs) {
    const current = new URL('../' + file, import.meta.url)
    for (const [, link] of read(file).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(https?:|#)/.test(link)) continue
      const url = new URL(link, current)
      assert.ok(existsSync(url), file + ' links to missing ' + link)
    }
  }
})
