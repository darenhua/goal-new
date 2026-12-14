import { all, ensure, ref, key, same, get, once, settled, outcome, acyclic } from './records.mjs'

export function openFeedback(s) {
  const done = new Set(
    all(s, 'judgment')
      .filter((x) => x.kind === 'decision' && ['resolved', 'dismiss'].includes(x.disposition))
      .map((x) => x.feedback),
  )
  return all(s, 'judgment').filter((x) => x.kind === 'feedback' && !done.has(x.id))
}

export function effective(s, bet) {
  const checks = all(s, 'judgment').filter((j) => j.kind === 'check' && j.bet === bet)
  const replaced = new Set(checks.map((j) => j.supersedes))
  return checks.filter((j) => !replaced.has(j.id))
}

export function logicalGraph(s) {
  const active = [...Object.values(s.current), ...Object.values(s.heads).filter(Boolean)]
  return new Map(active.map((r) => [r.id, (get(s, r).needs || []).map((n) => n.ref.id)]))
}

export function validateDependencies(s) {
  acyclic(logicalGraph(s), 'Active validity dependencies')
}

/** Applicability is a read. Only declared needs and required proof count.
 * Provenance, ownership, baseline and the producing Idea never add edges here. */
export function validity(s) {
  const bypassed = new Set(),
    challenges = new Map(),
    byBet = new Map()
  const edges = new Map(),
    reverse = new Map(),
    failures = new Map(),
    memo = new Map()
  for (const j of all(s, 'judgment')) if (j.supersedes) bypassed.add(j.supersedes)
  for (const f of openFeedback(s))
    if (f.challenge) {
      const k = key(f.challenge)
      if (!challenges.has(k)) challenges.set(k, [])
      challenges.get(k).push(f.id)
    }
  for (const o of all(s, 'outcome')) byBet.set(o.bet, o)
  function add(from, to, relation) {
    const k = key(from),
      dest = key(to)
    if (!edges.has(k)) edges.set(k, [])
    edges.get(k).push({ to: ref(to), relation })
    if (!reverse.has(dest)) reverse.set(dest, [])
    reverse.get(dest).push({ to: ref(from), relation })
  }
  function fail(r, text) {
    const k = key(r)
    if (!failures.has(k)) failures.set(k, [])
    failures.get(k).push(text)
  }
  for (const record of all(s)) {
    const r = ref(record)
    if (challenges.has(key(r))) fail(r, 'Open challenge ' + challenges.get(key(r)).join(', '))
    for (const need of record.needs || []) add(r, need.ref, need.head)
    if (record.role === 'output') {
      if (!same(s.heads[record.owner], r)) fail(r, 'Not the committed output')
      const bet = record.producer?.id
      const seal = bet && settled(s, bet)
      if (
        !seal ||
        !['accept', 'reverify'].includes(seal.disposition) ||
        !same(byBet.get(bet)?.candidate, r)
      ) {
        fail(r, record.producer ? 'No recorded acceptance' : 'Imported baseline')
        continue
      }
      add(r, seal, 'settlement')
      add(r, record.producer, 'bet')
      add(r, byBet.get(bet), 'outcome')
      for (const j of seal.judgments) add(r, once(s, j, 'judgment'), 'proof')
      for (const rid of byBet.get(bet).usedReturns) {
        const delivery = once(s, rid, 'return')
        // A route is checked when integrating, not a standing requirement.
        // Record a direct dispute on this Return, but never inherit future routing edits.
        if (delivery.use === 'part') {
          if (challenges.has(key(delivery))) add(r, delivery, 'part return')
          else {
            const k = key(delivery)
            if (!reverse.has(k)) reverse.set(k, [])
            reverse.get(k).push({ to: r, relation: 'consumed' })
          }
        }
      }
    } else if (record.type === 'return') {
      const route = s.bindings[record.child].returnTo
      if (route.anchor !== record.destination.id) fail(r, 'Return route changed')
      add(r, record.destination, 'destination')
      if (record.outcome === 'unresolved') fail(r, 'Unresolved return')
      if (record.result) add(r, record.result, 'result')
      for (const e of record.evidence) add(r, once(s, e, 'evidence'), 'observation')
    } else if (record.type === 'judgment' && record.kind === 'check') {
      if (bypassed.has(record.id)) fail(r, 'Verdict was superseded')
      if (record.verdict !== 'pass') fail(r, 'Verdict is ' + record.verdict)
      add(r, once(s, record.check, 'check'), 'planned check')
      for (const e of record.evidence) add(r, once(s, e, 'evidence'), 'proof')
    } else if (['formulation', 'idea', 'anchor', 'artifact'].includes(record.type)) {
      const now = s.current[record.id]
      if (!same(now, r)) fail(r, now ? 'Revised to ' + key(now) : 'Removed from current controls')
    }
  }
  // Iterative DFS keeps the supported depth independent of the JS call stack.
  function evaluate(r) {
    get(s, r)
    const active = new Set(),
      stack = [{ r: ref(r), seen: false }]
    while (stack.length) {
      const frame = stack.at(-1),
        k = key(frame.r)
      if (memo.has(k)) {
        stack.pop()
        continue
      }
      const outgoing = edges.get(k) || []
      if (!frame.seen) {
        const reasons = failures.get(k)
        if (reasons?.length) {
          memo.set(k, { ok: false, reason: reasons.join(' · '), path: [frame.r] })
          continue
        }
        if (active.has(k)) {
          memo.set(k, { ok: false, reason: 'Circular proof', path: [frame.r] })
          continue
        }
        active.add(k)
        frame.seen = true
        for (const e of outgoing) if (!memo.has(key(e.to))) stack.push({ r: e.to, seen: false })
      } else {
        const first = outgoing.map((e) => memo.get(key(e.to))).find((x) => !x.ok)
        memo.set(
          k,
          first
            ? { ok: false, reason: first.reason, path: [frame.r, ...first.path] }
            : { ok: true, reason: 'Applicable', path: [] },
        )
        active.delete(k)
        stack.pop()
      }
    }
    return memo.get(key(r))
  }
  function impact(r) {
    get(s, r)
    const queue = [{ ref: ref(r), path: [ref(r)], relation: 'subject' }],
      seen = new Set([key(r)])
    for (let i = 0; i < queue.length; i++) {
      const v = queue[i]
      for (const e of reverse.get(key(v.ref)) || []) {
        if (e.relation === 'consumed' && i !== 0) continue
        if (seen.has(key(e.to))) continue
        seen.add(key(e.to))
        queue.push({ ref: e.to, path: [...v.path, e.to], relation: e.relation })
      }
    }
    const affected = [],
      unaffected = []
    for (const [problem, head] of Object.entries(s.heads))
      if (head) {
        const row = queue.find((x) => same(x.ref, head))
        const item = { problem, head, status: evaluate(head), path: row?.path || [] }
        if (row) affected.push(item)
        else unaffected.push(item)
      }
    return { subject: r, consumers: queue.slice(1), affected, unaffected }
  }
  function requireRef(r) {
    const v = evaluate(r)
    ensure(v.ok, key(r) + ' is unavailable. ' + v.reason, v.path.map(key))
  }
  return { evaluate, impact, requireRef, challenges, edges, reverse }
}

export function impact(s, r) {
  return validity(s).impact(r)
}
export function applicable(s, r) {
  return validity(s).evaluate(r)
}
export function availableChecks(s, b) {
  const o = outcome(s, b.id)
  const js = effective(s, b.id)
  const v = validity(s)
  return b.checks.map((c) => {
    const j = js.find((j) => j.check === c.id)
    return {
      check: c,
      judgment: j || null,
      ok: Boolean(j && same(j.candidate, o?.candidate ?? null) && v.evaluate(ref(j)).ok),
    }
  })
}

/** Reasons an otherwise open attempt cannot use its pins now. The proof and
 * outcome are checked separately at settlement. Selection changes can reverse. */
export function betContext(s, b, v = validity(s)) {
  const problems = []
  const compare = (name, pin, now) => {
    if (!same(pin, now)) problems.push(name + ' changed from ' + key(pin) + ' to ' + key(now))
  }
  const p = b.problem.id
  compare('Formulation', b.problem, s.current[p])
  compare('Idea', b.idea, s.selection[p])
  compare('Baseline', b.baseline, s.heads[p])
  const seen = new Set()
  const checks = b.checks.flatMap((q) => (q.criterion ? [q.criterion] : []))
  for (const r of [
    ref(b),
    b.problem,
    b.idea,
    ...checks,
    ...b.checks.map((q) => ({ id: q.id, rev: 1 })),
    ...b.inputs.map((n) => n.ref),
  ]) {
    if (seen.has(key(r))) continue
    seen.add(key(r))
    if ((same(b.problem, r) || same(b.idea, r)) && !same(s.current[r.id], r)) continue
    const status = v.evaluate(r)
    if (!status.ok) problems.push(key(r) + ' · ' + status.reason)
  }
  if (s.bindings[p].retention === 'archived') problems.push('Archived Problem')
  return { ok: problems.length === 0, problems }
}
