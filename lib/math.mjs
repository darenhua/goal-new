/** Finite, deterministic calculations from Realizing Intent.
 * A forecast only applies to fixed binary choices with independent predictions,
 * exact construction and first-failing-group feedback. Live agent runs are measured. */
import { ensure, unique, acyclic } from './records.mjs'

export const counterGraph = {
  nodes: [
    { id: 'A', cost: 1 },
    { id: 'B', cost: 1 },
    { id: 'C', cost: 1 },
    { id: 'lookup', cost: 1 },
    { id: 'screen', cost: 1 },
  ],
  edges: [
    ['A', 'lookup'],
    ['B', 'lookup'],
    ['lookup', 'screen'],
    ['C', 'screen'],
  ],
  invalidates: { A: ['A'], B: ['B'], C: ['C'] },
}
export function partitions(protocol, ids) {
  const groups = typeof protocol === 'string' ? protocol.split('|').map((g) => [...g]) : protocol
  ensure(groups.length && groups.every((g) => g.length), 'Each review group must contain a choice')
  const all = unique(groups.flat())
  ensure(
    all.length === ids.length && all.every((k) => ids.includes(k)),
    'Review groups must partition the decision IDs',
  )
  return groups
}
export function price(graph) {
  const { nodes, edges, invalidates } = graph
  const costs = new Map(),
    children = new Map()
  for (const node of nodes) {
    ensure(
      !costs.has(node.id) && Number.isFinite(node.cost) && node.cost >= 0,
      'Use distinct nodes with nonnegative prices',
    )
    costs.set(node.id, node.cost)
    children.set(node.id, [])
  }
  for (const [u, v] of edges) {
    ensure(costs.has(u) && costs.has(v), 'Edge has unknown endpoint')
    children.get(u).push(v)
  }
  acyclic(children, 'Cost graph')
  for (const list of Object.values(invalidates))
    ensure(
      list.every((k) => costs.has(k)),
      'Unknown invalidated node',
    )
  const changed = (choices) => {
    const touched = new Set()
    for (const choice of choices) {
      ensure(Object.hasOwn(invalidates, choice), 'Unknown design choice')
      for (const v of invalidates[choice]) touched.add(v)
    }
    for (const v of touched) for (const next of children.get(v)) touched.add(next)
    return { nodes: [...touched], cost: [...touched].reduce((sum, k) => sum + costs.get(k), 0) }
  }
  return { changed, build: nodes.reduce((sum, v) => sum + v.cost, 0) }
}
export function profile({
  graph = counterGraph,
  protocol = 'AB|C',
  p = { A: 0.5, B: 0.5, C: 0.5 },
  work = 9,
  reviews = 2,
  inference = 0,
}) {
  const ids = Object.keys(graph.invalidates)
  ensure(ids.length <= 16 && ids.length > 0, 'Exact interactive enumeration supports 1–16 choices')
  ensure(
    Number.isSafeInteger(reviews) &&
      reviews >= 0 &&
      work >= 0 &&
      Number.isFinite(work) &&
      inference >= 0 &&
      Number.isFinite(inference),
    'Invalid budget',
  )
  ensure(
    Object.keys(p).length === ids.length &&
      ids.every((k) => Number.isFinite(p[k]) && p[k] >= 0.5 && p[k] <= 1),
    'Use one predictive accuracy between 0.5 and 1 for every choice',
  )
  const groups = partitions(protocol, ids),
    { changed, build } = price(graph)
  const rows = [],
    sensitivity = {}
  for (let mask = 0; mask < 2 ** ids.length; mask++) {
    const errors = ids.filter((k, i) => mask & (1 << i))
    const probability = ids.reduce((v, k) => v * (errors.includes(k) ? 1 - p[k] : p[k]), 1)
    const repairs = groups
      .map((g) => g.filter((k) => errors.includes(k)))
      .filter((g) => g.length)
      .map((g) => ({ choices: g, ...changed(g) }))
    const cost = build + inference + repairs.reduce((v, r) => v + r.cost, 0)
    const count = 1 + repairs.length
    rows.push({ errors, probability, repairs, cost, reviews: count, ok: cost <= work && count <= reviews })
  }
  for (const [i, k] of ids.entries()) {
    sensitivity[k] = 0
    for (let m = 0; m < rows.length; m++)
      if (!(m & (1 << i)) && rows[m].ok && !rows[m | (1 << i)].ok) {
        sensitivity[k] += rows[m].probability / p[k]
      }
  }
  const feasible = rows.filter((row) => row.ok)
  return {
    build,
    inference,
    rows,
    success: feasible.reduce((v, r) => v + r.probability, 0),
    feasible: feasible.length,
    sensitivity,
  }
}

export function demand(input, reliability) {
  ensure(reliability > 0 && reliability <= 1, 'Choose a target in (0, 1]')
  let cdf = 0
  const rows = profile(input)
    .rows.filter((row) => row.probability > 0)
    .sort((a, b) => a.cost - b.cost)
  if (reliability === 1) {
    if (rows.some((row) => row.reviews > (input.reviews ?? 2))) return Infinity
    return rows.at(-1).cost
  }
  // Compensated addition keeps small, nonzero tails visible.
  let rounding = 0
  for (const row of rows) {
    if (row.reviews > (input.reviews ?? 2)) continue
    const term = row.probability - rounding
    const next = cdf + term
    rounding = next - cdf - term
    cdf = next
    if (cdf >= reliability) return row.cost
  }
  return Infinity
}
export function allocate(input, plans) {
  ensure(
    plans.some((p) => p.cost === 0),
    'Include a free plan',
  )
  return plans
    .filter((plan) => plan.cost <= (input.work ?? 9))
    .map((plan) => {
      const forecast = profile({ ...input, p: plan.p, inference: plan.cost })
      return { ...plan, success: forecast.success }
    })
    .sort((a, b) => b.success - a.success || a.cost - b.cost)
}
export function dominates(u, v) {
  const codes = (r) => JSON.stringify([...r.errors].sort())
  const left = new Map(profile(u).rows.map((r) => [codes(r), r])),
    right = profile(v).rows
  ensure(
    right.length === left.size && right.every((r) => left.has(codes(r))),
    'Architectures must have the same choices',
  )
  const counterexample = right.find(
    (r) => left.get(codes(r)).cost > r.cost || left.get(codes(r)).reviews > r.reviews,
  )
  return { dominates: !counterexample, counterexample: counterexample?.errors ?? null }
}

export function threshold(levels, probes, batches) {
  ensure(
    [levels, probes, batches].every(Number.isSafeInteger) && levels > 0 && probes >= 0 && batches > 0,
    'Invalid threshold problem',
  )
  const q = Math.floor(probes / batches),
    s = probes % batches
  const distinguishable = Math.min(levels, (q + 1) ** (batches - s) * (q + 2) ** s)
  return { shortBatch: q, longBatch: q + 1, longCount: s, distinguishable, success: distinguishable / levels }
}

// A finite changing question. Each move supplies a finite list of continuation IDs.
export function guaranteed(states, start, reviews) {
  ensure(Number.isInteger(reviews) && reviews >= 0, 'Invalid exploration allowance')
  const memo = new Map()
  function visit(k, j) {
    const slot = JSON.stringify([k, j])
    if (memo.has(slot)) return memo.get(slot)
    const state = states[k]
    ensure(state && state.finish >= 0, 'Missing finish cost')
    let best = { cost: state.finish, action: 'finish' }
    if (j > 0)
      for (const d of state.demos ?? []) {
        ensure(d.cost >= 0 && d.replies.length, 'Invalid demonstration')
        const cost = d.cost + Math.max(...d.replies.map((next) => visit(next, j - 1).cost))
        if (cost < best.cost) best = { cost, action: d.name }
      }
    memo.set(slot, best)
    return best
  }
  return visit(start, reviews)
}

// Exact score accounting only across a declared fixed scale.
export function progress(initial, gains) {
  ensure(
    Number.isFinite(initial) && gains.every((g) => Number.isFinite(g) && g > 0),
    'Every certified lower gain must be positive',
  )
  return gains.reduce((q, g) => q + g, initial)
}

// Appendix B, Proposition 3. A term records total work and the number of
// failed reviews before the one shared final confirmation. Independence is
// an assumption supplied by the caller. Disjoint IDs and costs are checked.
export function productLaw(parts, work, reviews) {
  ensure(Array.isArray(parts) && parts.length > 0, 'Supply at least one project')
  ensure(
    Number.isFinite(work) && work >= 0 && Number.isSafeInteger(reviews) && reviews >= 0,
    'Invalid budget',
  )
  const nodes = new Set(),
    choices = new Set()
  const record = (set, id) => {
    ensure(!set.has(id), 'This product requires disjoint choices and rebuild nodes')
    set.add(id)
  }
  let rows = [{ cost: 0, failures: 0, probability: 1 }]
  let build = 0
  for (const input of parts) {
    const graph = input.graph ?? counterGraph
    for (const n of graph.nodes) record(nodes, n.id)
    for (const c of Object.keys(graph.invalidates)) record(choices, c)
    const forecast = profile(input)
    build += forecast.build + forecast.inference
    const combined = new Map()
    for (const x of rows)
      for (const y of forecast.rows) {
        if (!x.probability || !y.probability) continue
        const cost = x.cost + y.cost,
          failures = x.failures + y.reviews - 1
        const key = JSON.stringify([cost, failures])
        if (!combined.has(key)) combined.set(key, { cost, failures, probability: 0 })
        combined.get(key).probability += x.probability * y.probability
      }
    rows = [...combined.values()]
  }
  const success = rows
    .filter((t) => t.cost <= work && t.failures + 1 <= reviews)
    .reduce((sum, t) => sum + t.probability, 0)
  return { build, rows, success }
}

export function stabilityBound(variation) {
  ensure(
    Array.isArray(variation) && variation.every((x) => Number.isFinite(x) && x >= 0 && x <= 1),
    'Use a variation bound in [0, 1] at each stage',
  )
  return Math.min(
    1,
    variation.reduce((sum, x) => sum + x, 0),
  )
}

// Appendix C, fair independent bits, no work limit, multiple feedback rules.
export function reviewContent(n, reviews) {
  ensure(
    Number.isSafeInteger(n) && n > 0 && n <= 48 && Number.isSafeInteger(reviews) && reviews >= 0,
    'Choose 1–48 choices and a nonnegative review cap',
  )
  let count = 0,
    binomial = 1
  for (let k = 0; k <= Math.min(n, reviews - 1); k++) {
    count += binomial
    binomial = (binomial * (n - k)) / (k + 1)
  }
  return {
    passFail: Math.min(1, reviews / 2 ** n),
    first: count / 2 ** n,
    all: reviews === 0 ? 0 : reviews === 1 ? 1 / 2 ** n : 1,
  }
}
