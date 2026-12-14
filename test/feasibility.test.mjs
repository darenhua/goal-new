import { test } from 'node:test'
import assert from 'node:assert/strict'
import { maximin, feasibleMenu } from '../lib/feasibility.mjs'
import { profile, productLaw, stabilityBound, reviewContent, demand } from '../lib/math.mjs'
const q = (t) => {
  const [n, d = '1'] = t.split('/')
  return Number(n) / Number(d)
}
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, [a, b].join(' vs '))
const total = (a) => a.reduce((x, y) => x + y, 0)

function verifyBounds(matrix) {
  const answer = maximin(matrix)
  const rows = answer.policyMix.map(q),
    columns = answer.environmentMix.map(q)
  for (const d of [rows, columns]) {
    close(total(d), 1)
    assert.ok(d.every((x) => x >= 0))
  }
  const byState = columns.map((_, j) => total(rows.map((w, i) => w * matrix[i][j])))
  const byPolicy = rows.map((_, i) => total(columns.map((w, j) => w * matrix[i][j])))
  close(Math.min(...byState), answer.success)
  close(Math.max(...byPolicy), answer.success)
  byState.forEach((v, j) => close(v, q(answer.perEnvironment[j])))
  byPolicy.forEach((v, i) => close(v, q(answer.perPolicy[i])))
}

test('a lower lottery and independent upper bound agree on all 512 three by three binary matrices', () => {
  for (let bits = 0; bits < 512; bits++)
    verifyBounds([0, 1, 2].map((i) => [0, 1, 2].map((j) => (bits >> (i * 3 + j)) & 1)))
  for (const m of [1, 2, 3, 4, 5])
    for (const n of [1, 2, 3, 4, 5]) {
      const matrix = Array.from({ length: m }, (_, i) =>
        Array.from({ length: n }, (_, j) => ((13 * i + 7 * j + 3 * i * j) % 23) / 25),
      )
      verifyBounds(matrix)
    }
})
test('indistinguishable disjoint targets and exact rational boundary cases', () => {
  for (let m = 1; m <= 5; m++) {
    const matrix = Array.from({ length: m }, (_, i) => Array.from({ length: m }, (_, j) => Number(i === j)))
    assert.equal(maximin(matrix).exact, m === 1 ? '1' : '1/' + m)
  }
  const x = maximin(
    [
      [1, 0],
      [0, '1/3'],
    ],
    '1/4',
  )
  assert.deepEqual(x.policyMix, ['1/4', '3/4'])
  assert.equal(x.exact, '1/4')
  assert.equal(x.feasible, true)
  assert.equal(maximin([['0.333333333333']], '1/3').feasible, false)
  for (const matrix of [[], [[]], [[0, 1], [1]], [[1.1]], [[NaN]], [[null]], [['0/0']]])
    assert.throws(() => maximin(matrix))
})
test('a policy is admitted only if its worst-case work and reviews fit, with demand over the declared menu', () => {
  const menu = {
    work: 2,
    reviews: 1,
    target: '4/5',
    choices: [
      { work: 2, reviews: 1, rates: [1, 0] },
      { work: 2, reviews: 1, rates: [0, 1] },
      { work: 3, reviews: 2, rates: [1, 1] },
      { work: 4, reviews: 1, rates: ['4/5', '9/10'] },
    ],
  }
  assert.equal(feasibleMenu(menu).demand, 4)
  assert.equal(feasibleMenu(menu).atBudget.exact, '1/2')
  assert.equal(feasibleMenu({ ...menu, reviews: 2 }).demand, 3)
  assert.equal(feasibleMenu({ ...menu, target: 1 }).demand, null)
  assert.equal(feasibleMenu({ ...menu, work: 1 }).atBudget, null)
})
const part = (id, rate = 0.5, cost = 1) => ({
  graph: { nodes: [{ id, cost }], edges: [], invalidates: { [id]: [id] } },
  protocol: id,
  p: { [id]: rate },
})
test('independent projects concatenate groups, share one final review and preserve the full distribution', () => {
  const parts = [part('A', 0.75), part('B', 1), part('C', 0.5, 2)]
  const graph = {
    nodes: parts.flatMap((x) => x.graph.nodes),
    edges: [],
    invalidates: { A: ['A'], B: ['B'], C: ['C'] },
  }
  for (let work = 0; work < 11; work++)
    for (let reviews = 0; reviews <= 4; reviews++) {
      const combined = productLaw(parts, work, reviews)
      const full = profile({ graph, p: { A: 0.75, B: 1, C: 0.5 }, protocol: 'A|B|C', work, reviews })
      assert.equal(combined.success, full.success)
      assert.equal(total(combined.rows.map((x) => x.probability)), 1)
    }
  assert.throws(() => productLaw([part('A'), part('A')], 10, 2))
  assert.equal(stabilityBound([0.5, 0.25]), 0.75)
  assert.equal(stabilityBound([0.9, 0.2]), 1)
  assert.throws(() => stabilityBound([-1]))
})
test('review content and architecture bounds match exhaustive repair profiles', () => {
  for (let n = 1; n <= 8; n++) {
    const ids = [...'ABCDEFGH'].slice(0, n)
    const graph = {
      nodes: ids.map((id) => ({ id, cost: 1 })),
      edges: [],
      invalidates: Object.fromEntries(ids.map((x) => [x, [x]])),
    }
    const input = {
      graph,
      p: Object.fromEntries(ids.map((x) => [x, 0.5])),
      protocol: ids.join('|'),
      reviews: n + 1,
      work: 100,
    }
    for (let reviews = 0; reviews <= n + 2; reviews++) {
      const rates = reviewContent(n, reviews)
      assert.equal(rates.first, profile({ ...input, reviews }).success)
      assert.equal(rates.all, profile({ ...input, protocol: ids.join(''), reviews }).success)
      assert.ok(rates.passFail <= rates.first && rates.first <= rates.all)
    }
    assert.equal(demand(input, 1), 2 * n)
    graph.edges = ids.slice(1).map((id, i) => [ids[i], id])
    assert.equal(demand(input, 1), n + (n * (n + 1)) / 2)
    assert.equal(demand({ ...input, reviews: 2, protocol: ids.join('') }, 1), 2 * n)
  }
})
