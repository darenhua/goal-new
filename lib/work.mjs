/** Coordination is a projection, never a parallel source of truth. */
import { all, ref, get, once, selection, same, outcome, settled, root } from './records.mjs'
import { validity, betContext } from './validity.mjs'
import { spatial } from './views.mjs'
import { answered as questionAnswered } from './questions.mjs'

export const running = (j) => j && !j.ended && ['running', 'queued', 'checking'].includes(j.status)
export function work(s, jobs = [], start = root(s)) {
  const v = validity(s)
  const bets = all(s, 'bet'),
    history = all(s, 'return')
  const usable = history.filter(
    (r) =>
      r.use === 'part' &&
      r.outcome === 'accepted' &&
      same(r.result, s.heads[r.child]) &&
      v.evaluate(ref(r)).ok,
  )
  const selected = spatial(s, start).nodes
  // A single focus row cannot represent all questions on parallel Bets.
  const waiting = (j) => j.status === 'question' && j.question && !questionAnswered(s, j)
  const questions = jobs
    .filter((j) => waiting(j) && !outcome(s, j.request.bet) && !settled(s, j.request.bet))
    .map((j) => ({
      run: j.id,
      problem: j.request.problem,
      bet: j.request.bet,
      subject: j.question.subject,
      changed: !!j.drift,
    }))
  const rows = selected.map((node) => {
    const problem = node.id
    const h = selection(s, problem)
    const recent = jobs.filter((job) => job.request.problem === problem).sort((a, b) => b.started - a.started)
    const active = recent.find(running)
    const open = bets.filter((b) => b.problem.id === problem && !settled(s, b.id)).reverse()
    const pending = open.filter((b) => betContext(s, b, v).ok && !outcome(s, b.id))
    const completed = open.find((b) => outcome(s, b.id))
    const awaiting = open.find(
      (b) => !outcome(s, b.id) && recent.some((j) => j.request.bet === b.id && (j.candidate || waiting(j))),
    )
    const bet = active?.request.bet
      ? once(s, active.request.bet)
      : (completed ?? awaiting ?? pending[0] ?? open[0])
    const betId = bet?.id
    const parts = h.parts.map((k) => {
      const delivery = usable.findLast((r) => r.child === k)
      return { child: k, result: s.heads[k], delivery: delivery?.id ?? null }
    })
    const missing = parts.filter((p) => !p.delivery).map((p) => p.child)
    const latest = recent.find((j) => j.request.bet === betId && (j.candidate || waiting(j)))
    const answered = bets.findLast(
      (b) => b.problem.id === problem && settled(s, b.id)?.disposition === 'complete-investigation',
    )
    const head = s.heads[problem]
    const status = head ? v.evaluate(head) : null
    const parent = node.binding.parent
    const needsReturn =
      parent &&
      selection(s, parent).parts.includes(problem) &&
      status?.ok &&
      !usable.some((r) => r.child === problem)
    const needsFinding =
      answered &&
      parent &&
      selection(s, parent).investigations.includes(problem) &&
      !history.some((r) => r.bet === answered.id && r.use === 'evidence' && v.evaluate(ref(r)).ok)
    let stage
    if (active) stage = 'running'
    else if (completed) stage = betContext(s, bet, v).ok ? 'judge' : 'revise'
    else if (latest && betId)
      stage = waiting(latest)
        ? latest.drift
          ? 'questionChanged'
          : 'question'
        : latest.drift
          ? 'late'
          : 'inspect'
    else if (bet && !betContext(s, bet, v).ok) stage = 'revise'
    else if (needsReturn && !betId) stage = 'return'
    else if (!betId && needsFinding) stage = 'finding'
    else if (!betId && answered && !head) stage = 'answered'
    else if (!betId) stage = status?.ok ? 'usable' : head && get(s, head).producer ? 'repair' : 'plan'
    else if (missing.length && bet.purpose !== 'investigation') stage = 'waiting'
    else if (bet.purpose === 'investigation') stage = 'investigate'
    else stage = 'ready'
    return {
      problem,
      depth: node.depth,
      relation: node.relation,
      stage,
      open: open.length,
      bet: betId ?? answered?.id ?? null,
      run: active?.id ?? latest?.id ?? null,
      parts,
      missing,
      returns: parts.flatMap((x) => (x.delivery ? [x.delivery] : [])),
      head,
      status,
    }
  })
  return {
    rows,
    questions,
    running: jobs.filter(running).length,
    available: rows.filter((x) => x.stage === 'ready'),
    decisions: rows.filter((x) =>
      [
        'judge',
        'question',
        'questionChanged',
        'inspect',
        'return',
        'finding',
        'late',
        'revise',
        'repair',
      ].includes(x.stage),
    ),
  }
}
