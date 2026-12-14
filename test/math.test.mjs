import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  price,
  profile,
  demand,
  partitions,
  allocate,
  dominates,
  threshold,
  guaranteed,
  progress,
  counterGraph,
} from '../lib/math.mjs'

test('paper examples, marginal values, feasibility and paid inference', () => {
  assert.equal(profile({ protocol: 'A|B|C' }).success, 4 / 8)
  const five = profile({})
  assert.equal(five.success, 5 / 8)
  assert.deepEqual(
    five.rows
      .filter((r) => r.ok)
      .map((r) => r.errors.join(''))
      .sort(),
    ['', 'A', 'AB', 'B', 'C'],
  )
  assert.deepEqual(five.sensitivity, { A: 0.25, B: 0.25, C: 0.75 })
  assert.equal(profile({ protocol: 'ABC' }).success, 7 / 8)
  const free = { A: 0.5, B: 0.5, C: 0.5 }
  const menu = ['A', 'B', 'C'].map((choice) => ({ choice, cost: 1, p: { ...free, [choice]: 0.75 } }))
  menu.push({ choice: 'base', cost: 0, p: free })
  assert.equal(allocate({ work: 9 }, menu)[0].success, 5 / 8)
  const paid = allocate({ work: 10 }, menu)
  assert.equal(paid[0].choice, 'C')
  assert.equal(paid[0].success, 13 / 16)
  assert.equal(paid.find((x) => x.choice === 'A').success, 11 / 16)
  assert.equal(Math.min(...menu.map((k) => demand({ p: k.p, inference: k.cost }, 0.8))), 10)
  assert.equal(demand({ reviews: 0 }, 0.01), Infinity)
  assert.equal(demand({ p: { A: 1, B: 1, C: 1 }, reviews: 1 }, 1), 5)
  assert.equal(demand({ p: { A: 1, B: 1, C: 1 - Number.EPSILON }, reviews: 1 }, 1), Infinity)
  assert.equal(demand({ p: { A: 1, B: 1, C: 1 - Number.EPSILON }, reviews: 2 }, 1), 7)
  assert.equal(progress(10, [1, 3, 4]), 18)
  assert.throws(() => progress(1, [1, 0]))
})

function graph(n, style) {
  const keys = [...'ABC'].slice(0, n)
  const nodes = keys.map((id) => ({ id, cost: 1 }))
  const edges = []
  if (style === 'line') for (let i = 1; i < n; i++) edges.push([keys[i - 1], keys[i]])
  if (style === 'common') {
    nodes.push({ id: 'handler', cost: 1 }, { id: 'endpoint', cost: 1 })
    for (const k of keys) edges.push([k, 'handler'])
    edges.push(['handler', 'endpoint'])
  }
  return { nodes, edges, invalidates: Object.fromEntries(keys.map((k) => [k, [k]])) }
}
test('shared construction, invalidation cycles, architecture dominance and non-dominance', () => {
  const g = price(counterGraph)
  assert.equal(g.changed(['A', 'B']).cost, 4)
  assert.equal(g.changed(['A', 'C']).cost, 4)
  assert.equal(g.changed(['A', 'B', 'C']).cost, 5)
  assert.equal(g.changed([]).cost, 0)
  assert.throws(
    () =>
      price({
        ...counterGraph,
        edges: [
          ['A', 'screen'],
          ['screen', 'A'],
        ],
      }),
    /acyclic/,
  )
  assert.throws(() => partitions('AB|AC', [...'ABC']))
  assert.throws(() => profile({ p: { A: 0.4, B: 0.5, C: 0.5 } }))
  assert.equal(dominates({ protocol: 'ABC' }, { protocol: 'AB|C' }).dominates, true)
  assert.equal(dominates({ protocol: 'AB|C' }, { protocol: 'ABC' }).dominates, false)
  for (const protocol of ['ABC', 'A|B|C']) {
    const x = { graph: graph(3, 'free'), protocol, reviews: 4 }
    const y = { ...x, graph: graph(3, 'line') }
    assert.equal(dominates(x, y).dominates, true)
    assert.equal(demand(x, 1), 6)
    assert.equal(demand(y, 1), protocol === 'ABC' ? 6 : 9)
    for (let b = 0; b < 12; b++)
      assert.ok(profile({ ...x, work: b }).success >= profile({ ...y, work: b }).success)
  }
})

// Independent decision-tree search. Set the observed proposal to zero by
// symmetry. Every target keeps its original mass. Try every binary string on
// each branch, including guesses that change unrevealed choices.
function exhaustive(n, style, groupMasks, p) {
  const strings = Array.from({ length: 2 ** n }, (_, i) => i)
  const initial = n + (style === 'common' ? 2 : 0)
  const mass = strings.map((z) => p.reduce((w, v, i) => w * ((z >> i) & 1 ? 1 - v : v), 1))
  const reprice = (bits) => {
    if (!bits) return 0
    if (style === 'line') return n - Math.log2(bits & -bits)
    return bits.toString(2).replaceAll('0', '').length + (style === 'common' ? 2 : 0)
  }
  const memo = new Map()
  function search(budget, reviews, prev, targets) {
    if (!reviews || budget < 0) return 0
    const k = [budget, reviews, prev, targets].join('/')
    if (memo.has(k)) return memo.get(k)
    let best = 0
    for (const action of strings) {
      const cost = prev === -1 ? initial : reprice(prev ^ action)
      if (cost > budget) continue
      let win = 0
      const buckets = new Map()
      for (const z of strings)
        if (targets & (1 << z)) {
          if (action === z) win += mass[z]
          else {
            const wrong = action ^ z
            const reply = groupMasks.find((mask) => mask & wrong) & wrong
            buckets.set(reply, (buckets.get(reply) || 0) | (1 << z))
          }
        }
      for (const sub of buckets.values()) win += search(budget - cost, reviews - 1, action, sub)
      best = Math.max(best, win)
    }
    memo.set(k, best)
    return best
  }
  return (b, r) => search(b, r, -1, (1 << (2 ** n)) - 1)
}
test('exact ordered review agrees with exhaustive adaptive choice of every next submission', (t) => {
  const cases = [
    ['A', [1]],
    ['AB', [3]],
    ['A|B', [1, 2]],
    ['B|A', [2, 1]],
    ['ABC', [7]],
    ['AB|C', [3, 4]],
    ['C|AB', [4, 3]],
    ['A|BC', [1, 6]],
    ['B|AC', [2, 5]],
    ['A|B|C', [1, 2, 4]],
    ['C|B|A', [4, 2, 1]],
  ]
  let checks = 0
  for (const style of ['line', 'free', 'common'])
    for (const [protocol, masks] of cases) {
      const keys = [...protocol.replaceAll('|', '')].sort()
      for (const probabilities of [
        [0.5, 0.5, 0.5],
        [0.75, 0.5, 0.875],
        [1, 0.5, 0.75],
      ]) {
        const pr = probabilities.slice(0, keys.length)
        const search = exhaustive(keys.length, style, masks, pr)
        const p = Object.fromEntries(keys.map((k, i) => [k, pr[i]]))
        const g = graph(keys.length, style)
        for (let b = 0; b <= 14; b++)
          for (let r = 0; r <= 4; r++) {
            const answer = profile({ graph: g, p, protocol, work: b, reviews: r })
            assert.equal(answer.success, search(b, r), JSON.stringify({ style, protocol, b, r, pr }))
            checks++
          }
      }
    }
  t.diagnostic(checks + ' comparisons across independent, chain and shared rebuilds')
})
test('measured veil controls match predicted feasibility and realized partial costs', () => {
  const calibration = JSON.parse(readFileSync(new URL('../eval/scores.json', import.meta.url))).calibration
  assert.equal(calibration.length, 24)
  assert.equal(new Set(calibration.map((c) => [c.protocol, ...c.errors].join('-'))).size, 24)
  for (const observed of calibration) {
    const f = profile({ graph: graph(3, 'common'), protocol: observed.protocol })
    const row = f.rows.find((r) => r.errors.join() === observed.errors.join())
    assert.equal(row.ok, observed.success)
    const repair = row.repairs[0]
    const extra = repair && 5 + repair.cost <= 9
    assert.equal(observed.credits, extra ? 5 + repair.cost : 5)
    assert.equal(observed.reviews, extra ? 2 : 1)
  }
})
test('adaptive threshold formula agrees with all integer splits and changing-question minimax', (t) => {
  const H = [[1]]
  for (let b = 0; b <= 65; b++) H[0][b] = 1
  let checks = 0
  for (let r = 1; r <= 12; r++) {
    H.push([])
    for (let b = 0; b <= 65; b++) {
      H[r][b] = Math.max(...Array.from({ length: b + 1 }, (_, k) => (k + 1) * H[r - 1][b - k]))
      for (const n of [1, 7, 64, 1001, 1e10]) {
        assert.equal(threshold(n, b, r).distinguishable, Math.min(n, H[r][b]))
        checks++
      }
    }
  }
  t.diagnostic(checks + ' threshold checks')
  for (const [b, r] of [
    [63, 1],
    [9, 3],
    [6, 6],
  ]) {
    assert.equal(threshold(64, b, r).success, 1)
    assert.ok(threshold(64, b - 1, r).success < 1)
  }
  const states = {
    start: {
      finish: Infinity,
      demos: [
        { name: 'mock', cost: 1, replies: ['m1', 'm2'] },
        { name: 'prototype', cost: 3, replies: ['p1', 'p2'] },
      ],
    },
    m1: { finish: 2 },
    m2: { finish: 7 },
    p1: { finish: 1 },
    p2: { finish: 4 },
  }
  assert.deepEqual(guaranteed(states, 'start', 1), { action: 'prototype', cost: 7 })
  assert.equal(guaranteed(states, 'start', 0).cost, Infinity)
})

import { architecture, simulate } from '../lib/scenario.mjs'
import { examples } from '../tools/examples.mjs'
import { replay, at } from '../lib/core.mjs'
import { key } from '../lib/records.mjs'
import { validity } from '../lib/validity.mjs'
import data from '../examples/journey-live.json' with { type: 'json' }

test('project repair estimates agree with the actual validity paths, before and after evolution', () => {
  for (const s of [examples.correction().s, examples.nested().s, replay(data.commands)]) {
    const v = validity(s)
    for (const version of [
      s,
      at(
        s,
        s.receipts.find(
          (r) =>
            r.command.op === 'settleBet' &&
            r.command.disposition === 'accept' &&
            s.records[r.command.bet][0].problem.id === 'app',
        ).version,
      ),
    ]) {
      const arch = architecture(version, 'app')
      const observation = simulate(arch, {
        choices: arch.criteria.map((c) => ({ key: key(c.pin), accuracy: 0.5, group: 1 })),
        reviews: 2,
        work: 2 * arch.nodes.length,
      })
      assert.equal(observation.recovery.success, 1)
      assert.equal(observation.recovery.build, arch.nodes.length)
      for (const row of observation.impacts) {
        const recorded = validity(version)
          .impact(row.criterion)
          .affected.map((a) => a.problem)
        assert.deepEqual(row.nodes.sort(), recorded.filter((k) => arch.nodes.some((n) => n.id === k)).sort())
      }
    }
    assert.ok(v.evaluate(s.heads.app).ok)
  }
  const s = examples.correction().s
  const plan = architecture(s, 'app', 'plan'),
    actual = architecture(s, 'app')
  assert.ok(actual.edges.some(([a, b]) => a === 'identity' && b === 'display'))
  assert.ok(!plan.edges.some(([a, b]) => a === 'identity' && b === 'display'))
  assert.throws(() => architecture(at(s, 1), 'app'), /applicable/)
})
test('changing review granularity changes recovery, with shared rebuilding counted once', () => {
  const s = replay(data.commands)
  const arch = architecture(s, 'app')
  const choices = arch.criteria.map((c, i) => ({ key: key(c.pin), accuracy: 0.5, group: i + 1 }))
  const x = simulate(arch, { choices, reviews: 2, work: 6 })
  assert.equal(x.recovery.success, 0.5)
  assert.equal(x.required, null)
  assert.equal(x.mergedSuccess, 1)
  assert.deepEqual(
    x.impacts.map((r) => r.cost),
    [1, 2, 2],
  )
  assert.equal(
    simulate(arch, {
      choices: choices.map((c) => ({ ...c, group: 1 })),
      work: 6,
      reviews: 2,
    }).recovery.rows.at(-1).cost,
    6,
  )
  assert.throws(() => simulate(arch, { choices: [choices[0], choices[0]], work: 3, reviews: 2 }))
  assert.throws(() => simulate(arch, { choices, costs: { app: -1 }, work: 3, reviews: 2 }))
})
