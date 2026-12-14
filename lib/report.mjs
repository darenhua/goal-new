/**
 * Project handoff. Journal events are compared over (since, version].
 * Assignment logs can advance without a journal write, so expose a distinct
 * project-wide snapshot rather than pretending they happened between edits.
 */
import { all, at, current, get, key, once, root, same } from './records.mjs'
import { validity } from './validity.mjs'
import { feedback } from './views.mjs'
import { work } from './work.mjs'

const text = (s) => String(s).slice(0, 900)
const seal = (d) => d === 'accept' || d === 'reverify'

export function defaultSince(s) {
  const p = root(s)
  const revisions = s.receipts.filter((r) =>
    r.changes.some((c) => c.key.kind === 'committed-output' && c.key.problem === p),
  )
  return revisions.at(-2)?.version ?? 0
}

function reliance(state, p, proof) {
  const r = state.heads[p]
  if (!r) return { head: null, status: 'empty' }
  const producer = get(state, r).producer?.id
  if (!producer) return { head: r, status: 'imported' }
  const status = proof.evaluate(r)
  return {
    head: r,
    bet: producer,
    status: status.ok ? 'applicable' : 'stale',
    ...(status.ok ? {} : { reason: status.reason, path: status.path }),
  }
}

function scopeChanges(old, s, p) {
  const f = current(s, p),
    before = old.bindings[p] && current(old, p)
  const criteria = []
  const ids = new Set([...(before?.criteria ?? []), ...f.criteria])
  for (const id of ids) {
    const from = before?.criteria.includes(id) ? current(old, id) : null
    const to = f.criteria.includes(id) ? current(s, id) : null
    if (same(from, to)) continue
    const describe = (c) => (c ? { ref: { id: c.id, rev: c.rev }, text: text(c.text) } : null)
    criteria.push({ before: describe(from), after: describe(to) })
  }
  const changed = before?.objective !== f.objective
  const selected = !same(old.selection[p], s.selection[p])
  return {
    criteria,
    ...(changed
      ? { objective: { before: before ? text(before.objective) : null, after: text(f.objective) } }
      : {}),
    ...(selected ? { selection: { before: old.selection[p] ?? null, after: s.selection[p] } } : {}),
  }
}

function assignments(jobs) {
  const rows = jobs.map((job) => {
    const candidate = job.candidate
    const observed = candidate?.verification
    const bound = !!candidate?.snapshot && candidate.checkedFiles === candidate.snapshot
    return {
      id: job.id,
      problem: job.request.problem,
      bet: job.request.bet ?? null,
      version: job.version,
      mode: job.request.mode,
      status: job.status,
      turns: job.turns.length,
      tokens: job.usage.tokens,
      incomplete: Boolean(job.usage.incomplete),
      active: !job.ended,
      finalTurn: candidate?.turn ?? null,
      check: observed ? (bound ? observed.status : 'unbound') : null,
      reviewer:
        candidate?.review?.verdict ?? (job.request.mode === 'review' ? job.review?.verdict : null) ?? null,
      practice: candidate?.practice?.reply?.confirmed ?? null,
    }
  })
  return {
    rows,
    tokens: rows.reduce((n, x) => n + x.tokens, 0),
    incomplete: rows.filter((row) => row.incomplete).length,
    active: rows.filter((row) => row.active).length,
    passed: rows.filter((row) => row.check === 'passed').length,
    checked: rows.filter((row) => row.check).length,
  }
}

export function reviewReport(s, since = defaultSince(s), jobs = []) {
  const old = at(s, since)
  const past = validity(old),
    present = validity(s)
  const board = work(s, jobs),
    selected = new Map(board.rows.map((r) => [r.problem, r]))
  const outcomes = new Map(all(s, 'outcome').map((o) => [o.bet, o]))
  const problems = Object.keys(s.bindings).map((p) => {
    const before = reliance(old, p, past),
      after = reliance(s, p, present)
    const scheduled = selected.get(p)
    return {
      problem: p,
      title: text(current(s, p).title),
      before,
      after,
      retained:
        before.status === 'applicable' && after.status === 'applicable' && same(before.head, after.head),
      selected: !!scheduled,
      stage: scheduled?.stage ?? null,
      missing: scheduled?.missing ?? [],
      ...scopeChanges(old, s, p),
    }
  })
  const decisions = [],
    reused = [],
    seen = new Map()
  const reviewed = new Set()
  for (const receipt of s.receipts) {
    const within = receipt.version > since
    for (const r of receipt.created) {
      const x = get(s, r)
      if (within && x.type === 'judgment' && x.kind === 'decision') reviewed.add(x.feedback)
      if (within && x.type === 'judgment' && x.kind === 'feedback') reviewed.add(x.id)
      if (x.type !== 'settlement') continue
      const { bet, disposition } = x
      const problem = once(s, bet, 'bet').problem.id
      const o = outcomes.get(bet)
      if (within)
        decisions.push({
          version: receipt.version,
          problem,
          bet,
          disposition,
          candidate: o?.candidate ?? null,
          judgments: x.judgments?.length ?? 0,
        })
      if (!seal(disposition)) continue
      for (const rid of o.usedReturns) {
        const delivery = once(s, rid, 'return')
        if (delivery.use !== 'part') continue
        const k = key(delivery.result)
        if (within && seen.has(k))
          reused.push({
            problem,
            bet,
            child: delivery.child,
            producedBy: delivery.bet,
            result: delivery.result,
            earlier: seen.get(k),
          })
        seen.set(k, bet)
      }
    }
  }
  const issues = feedback(s)
    .filter((x) => x.open || reviewed.has(x.feedback.id))
    .map((row) => ({
      id: row.feedback.id,
      problem: row.problem,
      subject: row.feedback.subject,
      challenge: row.feedback.challenge ?? null,
      text: text(row.feedback.text),
      open: row.open,
      decision: row.decisions.at(-1)?.disposition ?? null,
      corrections: row.corrections.map((b) => b.id),
    }))
  const awaiting = new Set(board.decisions.map((r) => r.problem))
  const openBets = all(s, 'bet')
    .filter((b) => !s.settlements[b.id])
    .map((b) => ({
      id: b.id,
      problem: b.problem.id,
      recorded: outcomes.has(b.id),
      selected: selected.has(b.problem.id),
    }))
  return {
    version: s.version,
    since,
    root: root(s),
    problems,
    decisions,
    reused,
    issues,
    openBets,
    attention: problems.filter((row) => awaiting.has(row.problem)).map((row) => row.problem),
    assignments: assignments(jobs),
  }
}
