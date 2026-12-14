import {
  all,
  at,
  binding,
  current,
  ensure,
  get,
  id,
  key,
  oneOf,
  once,
  outcome,
  ref,
  root,
  same,
  selection,
  settled,
} from './records.mjs'
import { effective, openFeedback, validity } from './validity.mjs'
import { can } from './core.mjs'
import { lineage, priorAttempts } from './lineage.mjs'

export function owner(s, r) {
  const v = get(s, r)
  if (v.type === 'formulation') return v.id
  if (v.owner) return v.owner
  if (v.type === 'idea') return v.problem
  if (v.type === 'bet') return v.problem.id
  if (v.bet) return once(s, v.bet, 'bet').problem.id
  if (v.subject) return owner(s, v.subject)
  if (v.type === 'evidence') {
    const first = all(s, 'outcome').find((o) => o.evidence.includes(v.id))
    if (first) return once(s, first.bet, 'bet').problem.id
  }
  return null
}

export function relation(s, p) {
  const b = binding(s, p)
  if (!b.parent) return 'root'
  const h = selection(s, b.parent)
  return h.parts.includes(p) ? 'part' : h.investigations.includes(p) ? 'evidence' : 'inactive'
}

export function tree(state, view = 'essential', t = state.version) {
  const s = at(state, t)
  oneOf(view, ['essential', 'local', 'history'], 'tree projection')
  const start = root(s)
  if (!start) return []
  const children = new Map(),
    rows = [],
    v = validity(s)
  for (const b of Object.values(s.bindings)) {
    if (!children.has(b.parent)) children.set(b.parent, [])
    children.get(b.parent).push(b.id)
  }
  const stack = [{ p: start, depth: 0, ancestor: null }]
  while (stack.length) {
    const { p, depth, ancestor } = stack.pop(),
      b = binding(s, p),
      f = current(s, p),
      head = s.heads[p]
    const show = view === 'history' || (view === 'local' ? b.retention === 'retained' : s.essential[p])
    if (show)
      rows.push({
        id: p,
        depth,
        visibleParent: ancestor,
        formulation: ref(f),
        title: f.title,
        relation: relation(s, p),
        essential: s.essential[p],
        binding: b,
        selected: s.selection[p],
        head,
        status: head ? v.evaluate(head) : null,
      })
    for (const child of [...(children.get(p) || [])].reverse())
      stack.push({ p: child, depth: depth + Number(show), ancestor: show ? p : ancestor })
  }
  return rows
}

export function spatial(state, problem, t = state.version) {
  const s = at(state, t),
    stack = [{ p: problem, depth: 0, relation: 'focus' }],
    nodes = []
  binding(s, problem)
  const options = new Map()
  for (const r of Object.values(s.current)) {
    const a = get(s, r)
    if (a.type === 'idea') {
      if (!options.has(a.problem)) options.set(a.problem, [])
      options.get(a.problem).push(a)
    }
  }
  while (stack.length) {
    const { p, depth, relation } = stack.pop(),
      b = binding(s, p),
      h = selection(s, p)
    const children = []
    if (b.retention !== 'archived')
      for (const [kind, members] of [
        ['part', h.parts],
        ['evidence', h.investigations],
      ]) {
        for (const child of members)
          if (binding(s, child).retention !== 'archived')
            children.push({ p: child, depth: depth + 1, relation: kind })
      }
    nodes.push({
      id: p,
      depth,
      relation,
      binding: b,
      essential: s.essential[p],
      formulation: current(s, p),
      selection: ref(h),
      alternatives: options.get(p),
      head: s.heads[p],
      children: children.map((x) => ({ child: x.p, use: x.relation })),
    })
    stack.push(...children.reverse())
  }
  return { version: t, problem, nodes }
}

export function compareIdeas(s, oldRef, newRef) {
  const a = get(s, oldRef, 'idea'),
    b = get(s, newRef, 'idea')
  ensure(a.problem === b.problem, 'Compare Ideas of the same Problem')
  const roles = (h) =>
    Object.fromEntries([...h.parts.map((k) => [k, 'part']), ...h.investigations.map((k) => [k, 'evidence'])])
  const l = roles(a),
    r = roles(b),
    result = { added: [], removed: [], retained: [], changedRole: [] }
  for (const child of new Set([...Object.keys(l), ...Object.keys(r)])) {
    if (!l[child]) result.added.push(child)
    else if (!r[child]) result.removed.push(child)
    else if (l[child] !== r[child]) result.changedRole.push({ child, from: l[child], to: r[child] })
    else result.retained.push(child)
  }
  return result
}

export function history(s, name) {
  id(name)
  return s.receipts.filter(
    (receipt) =>
      receipt.created.some((r) => r.id === name) ||
      receipt.changes.some(({ key: k }) => (k.id ?? k.problem ?? k.bet) === name) ||
      receipt.basis.some((r) => r.id === name) ||
      receipt.command.bet === name,
  )
}

export function temporal(state, problem, t = state.version) {
  const s = at(state, t),
    v = validity(s)
  binding(s, problem)
  const selections = [],
    versions = [],
    events = [],
    attempts = [],
    origins = []
  for (const receipt of s.receipts) {
    const { version, operation, basis, reason } = receipt
    const created = receipt.created.filter((r) => owner(s, r) === problem)
    const changes = receipt.changes.filter((c) => c.key.problem === problem || c.key.id === problem)
    if (!created.length && !changes.length) continue
    events.push({ version, operation, reason, basis, created, changes })
    for (const { key: k, before, after } of changes) {
      const row = { version, before, after, basis, reason }
      if (k.kind === 'selection') selections.push(row)
      if (k.kind === 'committed-output') {
        const producer = get(s, after).producer?.id
        versions.push({
          ...row,
          bet: producer ?? null,
          kind: producer ? settled(s, producer).disposition : 'import',
          status: v.evaluate(after),
        })
      }
    }
    for (const r of created) {
      const b = get(s, r)
      if (b.type !== 'bet') continue
      const o = outcome(s, b.id)
      const contributions = o ? o.usedReturns.map((rid) => once(s, rid, 'return')) : null
      attempts.push({ bet: b, settlement: settled(s, b.id), outcome: o ?? null, contributions })
      if (b.origin.priorBet) origins.push({ from: b.origin.priorBet, to: b.id })
    }
  }
  return { problem, version: t, events, selections, versions, attempts, origins }
}

export function deviations(s, b, o) {
  const changes = []
  if (!o) return changes
  for (const r of b.plannedSteps) {
    const actual = o.actualSteps.filter((a) => same(a.planned, r)),
      now = s.current[r.id]
    const planned = get(s, r, 'anchor')
    if (!actual.length) changes.push({ kind: 'unrealized', planned, actual })
    if (actual.length > 1) changes.push({ kind: 'split', planned, actual })
    if (actual.some((a) => a.changed)) changes.push({ kind: 'changed', planned, actual })
    if (!same(r, now)) changes.push({ kind: 'redline', planned, revised: now ? get(s, now) : null })
  }
  for (const a of o.actualSteps) if (!a.planned) changes.push({ kind: 'extra', actual: [a] })
  return changes
}

export function results(s, name) {
  const b = once(s, name, 'bet'),
    o = outcome(s, b.id) ?? null,
    j = effective(s, b.id),
    v = validity(s)
  const settlement = settled(s, name)
  const checks = b.checks.map((q) => {
    const proof = j.find((x) => x.check === q.id)
    return {
      ...q,
      judgment: proof ?? null,
      applicable: proof ? v.evaluate(ref(proof)) : null,
      history: all(s, 'judgment').filter((j) => j.check === q.id),
    }
  })
  return {
    bet: b,
    checks,
    outcome: o,
    settlement,
    candidate: o?.candidate ? get(s, o.candidate) : null,
    applicability: o?.candidate ? v.evaluate(o.candidate) : null,
    returns: o ? o.usedReturns.map((r) => once(s, r, 'return')) : null,
    evidence: o ? o.evidence.map((e) => once(s, e, 'evidence')) : [],
    deviations: deviations(s, b, o),
  }
}

/** The start snapshot is authoritative for the plan, the outcome for the actual graph. */
export function betRealization(s, name) {
  const b = once(s, name, 'bet'),
    planned = spatial(s, b.problem.id, b.openedAt)
  const stack = [b],
    nodes = {},
    v = validity(s)
  const usage = new Map()
  for (const o of all(s, 'outcome'))
    for (const rid of o.usedReturns) {
      if (!usage.has(rid)) usage.set(rid, [])
      usage.get(rid).push(o.bet)
    }
  while (stack.length) {
    const bet = stack.pop()
    if (nodes[bet.id]) continue
    const o = outcome(s, bet.id)
    const contributions = o
      ? o.usedReturns.map((name) => {
          const r = once(s, name, 'return'),
            child = once(s, r.bet, 'bet')
          stack.push(child)
          const uses = usage.get(name)
          return {
            delivery: r,
            bet: child.id,
            alsoUsedBy: uses.filter((k) => k !== bet.id),
            reused: uses.indexOf(bet.id) > 0,
            status: v.evaluate(ref(r)),
          }
        })
      : null
    const intended = all(s, 'bet')
      .filter((a) => a.forParentBet === bet.id)
      .map((a) => a.id)
    nodes[bet.id] = {
      bet,
      idea: get(s, bet.idea),
      outcome: o ?? null,
      settlement: settled(s, bet.id),
      intended,
      contributions,
    }
  }
  return { planned, root: b.id, nodes }
}

export function feedback(s, subject = null) {
  if (subject) get(s, subject)
  const unresolved = new Set(openFeedback(s).map((f) => f.id)),
    js = all(s, 'judgment'),
    bets = all(s, 'bet')
  return js
    .filter((j) => j.kind === 'feedback' && (!subject || same(subject, j.subject)))
    .map((f) => {
      const decisions = js.filter((j) => j.kind === 'decision' && j.feedback === f.id)
      const lineage = new Set([f.id, ...decisions.map((j) => j.id)])
      return {
        feedback: f,
        open: unresolved.has(f.id),
        problem: owner(s, f.subject),
        decisions,
        corrections: bets.filter((b) => b.feedback.includes(f.id) || b.basis.some((r) => lineage.has(r.id))),
        related: s.receipts.filter((r) => r.basis.some((b) => lineage.has(b.id))).map((r) => r.version),
      }
    })
}

export function inspect(s, name) {
  id(name)
  const binding = s.bindings[name] ?? null
  const outputOf = Object.values(s.bindings).find((p) => p.output === name)
  ensure(binding || outputOf || s.records[name], 'Unknown identity')
  return {
    binding,
    current: s.current[name] ?? null,
    head: outputOf ? s.heads[outputOf.id] : binding ? s.heads[name] : null,
    selected: s.selection[name] ?? null,
    records: s.records[name] || [],
    history: history(s, name),
  }
}
export function dag(s, p) {
  const name = binding(s, p).dag
  if (!name) return { control: null, steps: [], edges: [] }
  const control = current(s, name)
  const steps = control.anchors.map((r) => get(s, r))
  return { control, steps, edges: steps.flatMap((a) => a.after.map((from) => ({ from, to: a.id }))) }
}

export function summary(s, p = root(s)) {
  const local = temporal(s, p)
  const outcomes = local.versions.filter((v) => v.kind === 'accept')
  const used = new Set(),
    reused = []
  for (const version of local.versions)
    if (version.bet) {
      const o = outcome(s, version.bet)
      for (const rid of o.usedReturns) {
        const ret = once(s, rid, 'return')
        if (ret.use !== 'part') continue
        const k = key(ret.result)
        if (used.has(k))
          reused.push({ version: version.version, bet: version.bet, result: ret.result, child: ret.child })
        used.add(k)
      }
    }
  const graph = tree(s, 'history')
  return {
    improvements: outcomes.length,
    attempts: local.attempts.length,
    reassessments: local.versions.filter((v) => v.kind === 'reverify').length,
    openFeedback: openFeedback(s).length,
    reused,
    applicable: graph.filter((row) => row.status?.ok).map((x) => x.id),
    stale: graph.filter((row) => row.head && !row.status.ok && get(s, row.head).producer).map((x) => x.id),
  }
}

export const reads = {
  get,
  inspect,
  tree,
  spatial,
  temporal,
  compareIdeas,
  compareBets,
  betRealization,
  lineage,
  priorAttempts,
  history,
  results,
  impact: (s, r) => validity(s).impact(r),
  feedback,
  can,
  summary,
  dag,
  at,
}

/** Compare the actual contribution DAGs and the criteria visible at each
 * opening. Collapse repeated links by Return ID, never by a display label. */
export function compareBets(s, from, to) {
  const a = once(s, from, 'bet'),
    b = once(s, to, 'bet')
  ensure(a.problem.id === b.problem.id, 'Compare Bets on the same Problem')
  ensure(a.openedAt < b.openedAt, 'Choose the earlier attempt first')
  const before = betRealization(s, from),
    after = betRealization(s, to)
  const old = at(s, a.openedAt),
    next = at(s, b.openedAt)
  const materialized = (r) => {
    const m = new Map(),
      seen = new Set(),
      pending = [{ bet: r.root, depth: 0 }]
    for (let i = 0; i < pending.length; i++) {
      const { bet, depth } = pending[i]
      if (seen.has(bet)) continue
      seen.add(bet)
      for (const { delivery: d } of r.nodes[bet].contributions ?? []) {
        const list = m.get(d.child) ?? []
        if (!list.some((x) => x.delivery.id === d.id)) list.push({ depth: depth + 1, delivery: d })
        m.set(d.child, list)
        pending.push({ bet: d.bet, depth: depth + 1 })
      }
    }
    return m
  }
  const l = materialized(before),
    r = materialized(after)
  const contributions = [...new Set([...l.keys(), ...r.keys()])].map((child) => {
    const x = l.get(child) ?? [],
      y = r.get(child) ?? []
    const oldPart = x.find((row) => row.delivery.use === 'part')?.delivery
    const newPart = y.find((row) => row.delivery.use === 'part')?.delivery
    let change
    if (!x.length) change = 'added'
    else if (!y.length) change = 'removed'
    else if (Boolean(oldPart) !== Boolean(newPart)) change = 'role'
    else if (!newPart)
      change =
        x.length === y.length && x.every((row) => y.some((e) => e.delivery.id === row.delivery.id))
          ? 'reused-evidence'
          : 'evidence'
    else if (!newPart.result || !oldPart.result) change = 'incomplete'
    else if (same(oldPart.result, newPart.result)) change = 'reused'
    else if (
      settled(s, newPart.bet)?.disposition === 'reverify' &&
      same(once(s, newPart.bet, 'bet').baseline, oldPart.result)
    )
      change = 'reverified'
    else change = 'changed'
    return { child, change, before: x, after: y }
  })
  const anchors = (state, real) =>
    new Map(real.planned.nodes.flatMap((n) => n.formulation.criteria.map((id) => [id, state.current[id]])))
  const left = anchors(old, before),
    right = anchors(next, after)
  const criteria = [...new Set([...left.keys(), ...right.keys()])]
    .map((id) => ({ id, before: left.get(id) ?? null, after: right.get(id) ?? null }))
    .filter((row) => !same(row.before, row.after))
  return {
    from: a,
    to: b,
    related: b.origin.priorBet === a.id,
    criteria,
    contributions,
    before: before.nodes[from].outcome,
    after: after.nodes[to].outcome,
    feedback: b.feedback.filter((id) => !a.feedback.includes(id)).map((id) => once(s, id, 'judgment')),
  }
}
