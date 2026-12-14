/** Convert either actual acceptance bindings or the selected AND reduction
 * into a disposable, explicitly hypothetical, ordered-review cost model.
 * There is no semantic inference or modification of scientific records here. */
import { binding, current, ensure, get, key, ref, selection, oneOf, unique } from './records.mjs'
import { validity } from './validity.mjs'
import { price, profile, demand } from './math.mjs'

export function architecture(s, p, mode = 'actual') {
  binding(s, p)
  oneOf(mode, ['actual', 'plan'], 'scenario type')
  const v = validity(s),
    nodes = new Map(),
    criteria = new Map(),
    edges = []
  const pending = [p]
  const attach = (a, id) => {
    const k = key(a)
    if (!criteria.has(k)) criteria.set(k, { pin: ref(a), problem: a.owner, text: a.text, invalidates: [] })
    const links = criteria.get(k).invalidates
    if (!links.includes(id)) links.push(id)
  }
  for (let pos = 0; pos < pending.length; pos++) {
    const id = pending[pos]
    if (nodes.has(id)) continue
    const f = current(s, id)
    const head = s.heads[id]
    const uses = new Set()
    if (mode === 'plan') {
      for (const k of f.criteria) attach(current(s, k), id)
      for (const child of selection(s, id).parts) uses.add(child)
    } else {
      ensure(
        head && v.evaluate(head).ok,
        'Start from a currently applicable accepted version or use the selected plan.',
      )
      // Traverse proof pins to the next materialization boundary. We charge
      // each distinct output once. Follow declared sibling edges as well.
      const search = [head],
        seen = new Set()
      for (let j = 0; j < search.length; j++) {
        const r = search[j],
          k = key(r)
        if (seen.has(k)) continue
        seen.add(k)
        const rec = get(s, r)
        if (j > 0 && rec.type === 'artifact' && rec.role === 'output') {
          uses.add(rec.owner)
          continue
        }
        if (rec.type === 'anchor' && rec.kind === 'criterion') attach(rec, id)
        for (const edge of v.edges.get(k) ?? []) search.push(edge.to)
      }
    }
    nodes.set(id, { id, title: f.title, pin: mode === 'actual' ? head : s.selection[id] })
    for (const input of uses) {
      edges.push([input, id])
      pending.push(input)
    }
  }
  return {
    problem: p,
    version: s.version,
    mode,
    nodes: [...nodes.values()],
    edges,
    criteria: [...criteria.values()],
  }
}

export function simulate(arch, { choices, costs = {}, work, reviews, target = 0.8 }) {
  ensure(
    Array.isArray(choices) && choices.length >= 1 && choices.length <= 8,
    'Select one to eight binary criteria',
  )
  unique(choices, (c) => c.key, 'criterion')
  const invalidates = {},
    p = {},
    groups = new Map()
  const labels = choices.map(({ key: k, accuracy, group }, i) => {
    const criterion = arch.criteria.find((a) => key(a.pin) === k)
    ensure(criterion, 'Choose a criterion from this exact version')
    ensure(Number.isSafeInteger(group) && group > 0 && group <= 8, 'Use review groups 1–8')
    ensure(Number.isFinite(accuracy) && accuracy >= 0.5 && accuracy <= 1, 'Use 50–100% accuracy')
    const label = String.fromCharCode(65 + i)
    invalidates[label] = criterion.invalidates
    p[label] = accuracy
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group).push(label)
    return { label, criterion }
  })
  const graph = {
    nodes: arch.nodes.map(({ id }) => ({ id, cost: costs[id] ?? 1 })),
    edges: arch.edges,
    invalidates,
  }
  ensure(
    Number.isFinite(work) && work >= 0 && Number.isSafeInteger(reviews) && reviews >= 0,
    'Choose nonnegative work and review budgets',
  )
  const protocol = [...groups].sort((a, b) => a[0] - b[0]).map((row) => row[1])
  const input = { p, graph, work, reviews, protocol }
  const total = profile(input)
  const { changed } = price(graph)
  const impacts = labels.map(({ label, criterion }) => ({
    label,
    criterion: criterion.pin,
    ...changed([label]),
    pivotal: total.sensitivity[label],
  }))
  const required = demand(input, target)
  const merged = profile({ ...input, protocol: [Object.keys(p)] })
  return {
    architecture: arch,
    input,
    target,
    required: Number.isFinite(required) ? required : null,
    impacts,
    recovery: total,
    mergedSuccess: merged.success,
  }
}
