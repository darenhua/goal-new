import { all, at, binding, get, once, oneOf, ref, root, same, settled } from './records.mjs'
import { validity } from './validity.mjs'

/** Expand only the selected branch. Long retry chains remain one reference per node. */
export function priorAttempts(s, id) {
  const prior = []
  let prev = once(s, id, 'bet').origin.priorBet
  while (prev) {
    prior.push({ id: prev, disposition: settled(s, prev)?.disposition ?? 'pending' })
    prev = once(s, prev, 'bet').origin.priorBet
  }
  return prior.reverse()
}

/**
 * One vertex per producing Bet. Never match on bytes, current selection or
 * the parent originally contemplated. A finding is a contribution but
 * terminates the chain of required, accepted parts.
 */
export function lineage(state, problem = root(state), scope = 'auto', t = state.version) {
  const s = at(state, t)
  binding(s, problem)
  oneOf(scope, ['auto', 'versions', 'attempts'], 'contribution scope')
  const observations = new Map(all(s, 'outcome').map((o) => [o.bet, o]))
  const attempts = [...observations.keys()].filter((name) => once(s, name, 'bet').problem.id === problem)
  const versions = []
  for (const receipt of s.receipts) {
    for (const { key, after } of receipt.changes) {
      if (key.kind !== 'committed-output' || key.problem !== problem || !after) continue
      const producer = get(s, after).producer
      if (producer) versions.push(producer.id)
    }
  }
  if (scope === 'auto') scope = versions.length ? 'versions' : 'attempts'
  const roots = scope === 'versions' ? versions : attempts
  const valid = validity(s),
    nodes = [],
    edges = [],
    byId = new Map()
  const incoming = new Map(),
    committed = new Set(versions)
  const todo = roots.map((id) => ({ id, depth: 0 }))
  for (let i = 0; i < todo.length; i++) {
    const { id, depth } = todo[i]
    if (byId.has(id)) continue
    const bet = once(s, id, 'bet'),
      o = observations.get(id)
    const disposition = settled(s, id)?.disposition ?? 'pending'
    const candidate = o?.candidate ?? null
    const current = !!candidate && same(s.heads[bet.problem.id], candidate)
    const node = {
      id,
      depth,
      problem: bet.problem.id,
      title: get(s, bet.problem).title,
      openedAt: bet.openedAt,
      candidate,
      disposition,
      priorBet: bet.origin.priorBet ?? null,
      current,
      status: candidate ? valid.evaluate(candidate) : null,
      roots: [],
      partOf: [],
    }
    nodes.push(node)
    byId.set(id, node)
    const links = []
    for (const name of o?.usedReturns ?? []) {
      const r = once(s, name, 'return')
      const edge = {
        from: r.bet,
        to: id,
        delivery: ref(r),
        use: r.use,
        outcome: r.outcome,
        result: r.result ?? null,
      }
      edges.push(edge)
      links.push(edge)
      todo.push({ id: r.bet, depth: depth + 1 })
    }
    incoming.set(id, links)
  }
  // Reachability is computed per root, independently of how many paths
  // converge. Reverified versions can reuse parts without counting as advances.
  for (const id of roots) {
    const seen = new Set(),
      parts = new Set()
    const queue = [{ id, required: committed.has(id) }]
    for (let i = 0; i < queue.length; i++) {
      const { id: target, required } = queue[i]
      if (seen.has(target) && (!required || parts.has(target))) continue
      const node = byId.get(target)
      if (!seen.has(target)) node.roots.push(id)
      seen.add(target)
      if (required) {
        parts.add(target)
        if (node.depth) node.partOf.push(id)
      }
      for (const link of incoming.get(target)) {
        queue.push({
          id: link.from,
          required: required && link.use === 'part' && link.outcome === 'accepted',
        })
      }
    }
  }
  return { problem, version: t, scope, roots, versions, attempts, nodes, edges }
}
