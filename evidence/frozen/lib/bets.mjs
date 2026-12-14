import {
  all,
  binding,
  content,
  counts,
  current,
  ensure,
  equal,
  exact,
  fields,
  get,
  id,
  ids,
  key,
  list,
  needs,
  once,
  oneOf,
  outcome,
  ref,
  route,
  same,
  selection,
  settled,
  string,
  unique,
} from './records.mjs'
import { effective, openFeedback, validity } from './validity.mjs'

function liveBet(s, name) {
  const b = once(s, name, 'bet')
  ensure(!settled(s, name), 'Bet already settled')
  return b
}

function fb(s, name) {
  const j = once(s, name, 'judgment')
  ensure(j.kind === 'feedback', 'Expected feedback')
  return j
}

function temporalOrigin(s, p, origin) {
  fields(origin, ['kind', 'reason', 'priorBet'], 'Bet origin')
  const previous = all(s, 'bet').some((b) => b.problem.id === p)
  if (!previous) {
    ensure(
      origin.kind === 'initial' && !('priorBet' in origin) && !('reason' in origin),
      'The first Bet must be initial',
    )
  } else {
    oneOf(origin.kind, ['follow-up', 'independent'], 'origin for a later Bet')
    string(origin.reason, 'Reason for another Bet')
    if (origin.kind === 'follow-up')
      ensure(
        once(s, origin.priorBet, 'bet').problem.id === p,
        'The prior Bet must belong to the same Problem',
      )
    else ensure(!('priorBet' in origin), 'An independent Bet has no predecessor')
  }
  return origin
}

export function openBet(t, c) {
  t.fields(c, [
    'problem',
    'id',
    'purpose',
    'hypothesis',
    'procedure',
    'origin',
    'checks',
    'inputs',
    'plannedSteps',
    'feedback',
    'forParentBet',
    'allowance',
  ])
  const s = t.s,
    p = binding(s, c.problem, true),
    f = current(s, p.id, 'formulation')
  const purpose = oneOf(c.purpose, ['improvement', 'reassessment', 'investigation'], 'Bet purpose')
  const origin = temporalOrigin(s, p.id, c.origin)
  const inputs = needs(s, c.inputs ?? [])
  const v = validity(s)
  for (const n of inputs) {
    ensure(n.ref.id !== p.output, 'The baseline is provenance. It cannot be a self-dependency.')
    v.requireRef(n.ref)
  }
  const feedback = ids(c.feedback ?? [])
  for (const fid of feedback) fb(s, fid)
  const data = {
    problem: ref(f),
    idea: s.selection[p.id],
    baseline: s.heads[p.id],
    openedAt: s.version + 1,
    origin,
    basis: t.basis,
    purpose,
    hypothesis: string(c.hypothesis, 'Prediction'),
    procedure: string(c.procedure, 'Procedure'),
    inputs,
    feedback,
  }
  if (purpose === 'reassessment') ensure(data.baseline, 'A reassessment needs a committed baseline')
  if ('forParentBet' in c) {
    const parent = liveBet(s, c.forParentBet),
      h = get(s, parent.idea, 'idea')
    ensure(
      parent.problem.id === p.parent && [...h.parts, ...h.investigations].includes(p.id),
      'The parent Bet must include this child',
    )
    data.forParentBet = c.forParentBet
  }
  if (c.allowance) data.allowance = counts(c.allowance)
  data.plannedSteps = unique(
    list(c.plannedSteps ?? []).map((r) => {
      const a = get(s, r, 'anchor')
      ensure(
        a.kind === 'step' && a.owner === p.id && same(s.current[a.id], r),
        'Planned steps must be current and belong to this Problem',
      )
      return r
    }),
    key,
    'planned step',
  )
  const checks = list(c.checks, 'Checks')
  ensure(checks.length, 'Specify a check')
  data.checks = checks.map((raw) => {
    fields(raw, ['id', 'criterion', 'expectation', 'method', 'integration'], 'Check')
    const q = {
      id: id(raw.id),
      expectation: string(raw.expectation, 'Expectation'),
      method: string(raw.method, 'Check method'),
    }
    if (raw.criterion) {
      const a = get(s, raw.criterion, 'anchor')
      ensure(
        a.kind === 'criterion' && a.owner === p.id && same(a, s.current[a.id]),
        'Check must pin a current criterion of this Problem',
      )
      q.criterion = ref(a)
    }
    if ('integration' in raw) {
      ensure(typeof raw.integration === 'boolean', 'Integration marker must be boolean')
      q.integration = raw.integration
    }
    t.append('check', q.id, {
      ...Object.fromEntries(Object.entries(q).filter(([k]) => k !== 'id')),
      bet: id(c.id),
    })
    return q
  })
  if (purpose !== 'investigation')
    for (const criterion of f.criteria)
      ensure(
        data.checks.some((q) => q.criterion?.id === criterion),
        'Missing check for ' + criterion,
      )
  if (purpose !== 'investigation' && get(s, data.idea).parts.length)
    ensure(
      data.checks.some((q) => q.integration),
      'Include a check for the integrated behavior before opening the Bet',
    )
  t.append('bet', c.id, data)
}

function recordEvidence(t, c) {
  const xs = list(c.evidence ?? [])
  return unique(
    xs.map((e) => {
      if (typeof e === 'string') {
        once(t.s, e, 'evidence')
        string(c.reuseReason, 'Reason for reusing evidence')
        return e
      }
      fields(e, ['id', 'description', 'content'], 'Evidence')
      t.append('evidence', e.id, {
        description: string(e.description, 'Evidence description'),
        content: content(e.content),
      })
      return e.id
    }),
    (x) => x,
    'observation',
  )
}

function consumed(s, b, names) {
  const h = get(s, b.idea, 'idea')
  const parts = new Set(),
    deliveries = []
  for (const rid of ids(names)) {
    const r = once(s, rid, 'return')
    const part = r.use === 'part'
    ensure(
      (part ? h.parts : h.investigations).includes(r.child),
      'Return is outside the pinned ' + (part ? 'parts' : 'investigations'),
    )
    if (part) {
      ensure(!parts.has(r.child), 'Use only one part Return per child')
      parts.add(r.child)
    }
    deliveries.push(r)
  }
  return deliveries
}

// The projection of required inputs is derived, never trusted to a form.
export function requiredNeeds(s, b, deliveries, extra = []) {
  const pins = new Map()
  function add(n) {
    const existing = pins.get(n.ref.id)
    ensure(!existing || equal(existing, n), 'Conflicting input for ' + n.ref.id)
    pins.set(n.ref.id, n)
  }
  add({ head: 'current', ref: b.problem })
  for (const check of b.checks) if (check.criterion) add({ head: 'current', ref: check.criterion })
  for (const n of b.inputs) add(n)
  for (const r of deliveries) if (r.use === 'part' && r.result) add({ head: 'accepted', ref: r.result })
  for (const n of needs(s, extra)) add(n)
  const own = binding(s, b.problem.id).output
  ensure(!pins.has(own), 'A candidate cannot require its own output')
  return [...pins.values()]
}

export function recordOutcome(t, c) {
  t.fields(c, [
    'id',
    'bet',
    'candidate',
    'observation',
    'evidence',
    'reuseReason',
    'usedReturns',
    'actualSteps',
    'spent',
    'document',
    'source',
  ])
  const s = t.s,
    b = liveBet(s, c.bet)
  ensure(!outcome(s, b.id), 'This Bet has an outcome already')
  const data = {
    bet: b.id,
    observation: string(c.observation, 'Observation'),
    evidence: recordEvidence(t, c),
    usedReturns: ids(c.usedReturns ?? []),
  }
  if (c.reuseReason) data.reuseReason = string(c.reuseReason)
  if (c.document) data.document = content(c.document)
  if (c.source) {
    const source = fields(
      c.source,
      ['run', 'version', 'context', 'status', 'late', 'turn'],
      'Agent provenance',
    )
    id(source.run)
    string(source.status)
    if (source.turn != null)
      ensure(Number.isSafeInteger(source.turn) && source.turn > 0, 'Invalid agent turn')
    ensure(
      Number.isSafeInteger(source.version) &&
        source.version >= b.openedAt &&
        source.version <= s.version &&
        typeof source.late === 'boolean' &&
        /^sha256:[a-f0-9]{64}$/.test(source.context),
      'Invalid agent context',
    )
    data.source = source
  }
  if (c.spent) data.spent = counts(c.spent)
  const deliveries = consumed(s, b, data.usedReturns)
  data.actualSteps = list(c.actualSteps ?? []).map((step) => {
    fields(step, ['planned', 'realized', 'note', 'changed'], 'Actual step')
    if (step.planned) {
      exact(step.planned)
      ensure(
        b.plannedSteps.some((r) => same(r, step.planned)),
        'Cite an exact planned step or label the work extra',
      )
    }
    content(step.realized)
    if ('note' in step) string(step.note, 'Deviation note')
    if ('changed' in step) ensure(typeof step.changed === 'boolean', 'Changed marker must be boolean')
    return step
  })
  if (c.candidate) {
    fields(c.candidate, ['content', 'represents', 'needs'], 'Candidate')
    const p = binding(s, b.problem.id)
    const represents = ids(c.candidate.represents ?? [])
    for (const k of represents) binding(s, k)
    data.candidate = t.write('artifact', p.output, {
      role: 'output',
      owner: p.id,
      producer: ref(b),
      content: content(c.candidate.content),
      represents,
      anchors: [],
      needs: requiredNeeds(s, b, deliveries, c.candidate.needs ?? []),
    })
  }
  t.append('outcome', c.id, data)
}

function checkJudgment(t, c) {
  t.fields(c, ['id', 'kind', 'bet', 'candidate', 'check', 'verdict', 'evidence', 'supersedes'])
  const s = t.s,
    b = once(s, c.bet, 'bet'),
    o = outcome(s, b.id)
  ensure(o, 'Record an outcome before judging a check')
  ensure(c.candidate === null || exact(c.candidate), 'Name the exact candidate or null')
  ensure(same(c.candidate, o.candidate ?? null), 'This check belongs to another candidate')
  ensure(
    b.checks.some((q) => q.id === c.check),
    'Check belongs to another Bet',
  )
  const verdict = oneOf(c.verdict, ['pass', 'fail', 'uncertain'], 'verdict')
  const evidence = ids(c.evidence ?? [])
  for (const e of evidence) ensure(o.evidence.includes(e), 'Use evidence recorded in this outcome')
  if (verdict === 'pass') ensure(evidence.length, 'A passing verdict requires exact evidence')
  const prev = effective(s, b.id).find((j) => j.check === c.check)
  const data = {
    kind: 'check',
    bet: b.id,
    candidate: c.candidate,
    check: c.check,
    verdict,
    evidence,
    reason: string(c.reason, 'Judgment reason'),
  }
  if (prev || 'supersedes' in c) {
    ensure(
      prev && prev.id === c.supersedes && same(prev.candidate, c.candidate),
      'Supersede the current verdict for this exact check and candidate',
    )
    data.supersedes = prev.id
  }
  return data
}

function decision(t, c) {
  t.fields(c, ['id', 'kind', 'subject', 'feedback', 'source', 'correctiveBets', 'disposition', 'resolution'])
  const s = t.s
  get(s, c.subject)
  const d = { kind: c.kind, subject: c.subject, reason: string(c.reason, 'Decision rationale') }
  if (c.source) {
    get(s, c.source)
    d.source = c.source
  }
  if (c.feedback) {
    fb(s, c.feedback)
    d.feedback = c.feedback
    ensure(
      openFeedback(s).some((f) => f.id === c.feedback),
      'Feedback is already closed',
    )
  }
  if (c.correctiveBets) {
    d.correctiveBets = ids(c.correctiveBets)
    for (const id of d.correctiveBets) {
      const b = once(s, id, 'bet')
      if (c.feedback) ensure(b.feedback.includes(c.feedback), 'Corrective Bet must cite this feedback')
    }
  }
  if (c.disposition) {
    d.disposition = oneOf(c.disposition, ['investigate', 'correct', 'dismiss', 'resolved'], 'decision')
    ensure(c.feedback, 'Name the feedback this decision concerns')
    if (d.disposition === 'correct') ensure(d.source, 'Specify the diagnosed source')
  }
  if (d.disposition === 'resolved') {
    const r = get(s, c.resolution)
    const bet = r.type === 'bet' ? r.id : r.producer?.id
    ensure(bet && d.correctiveBets?.includes(bet), 'Include the corrective Bet that supplied the resolution')
    const seal = settled(s, bet)
    if (r.type === 'bet') {
      ensure(seal?.disposition === 'complete-investigation', 'Resolve an investigation with a completed Bet')
      const v = validity(s)
      for (const pin of [
        ref(r),
        ref(seal),
        ref(outcome(s, bet)),
        r.problem,
        ...r.inputs.map((n) => n.ref),
        ...r.checks.filter((q) => q.criterion).map((q) => q.criterion),
      ])
        v.requireRef(pin)
      for (const j of seal.judgments) v.requireRef({ id: j, rev: 1 })
    } else {
      ensure(
        r.role === 'output' && ['accept', 'reverify'].includes(seal?.disposition),
        'Resolve with an accepted corrective output',
      )
      validity(s).requireRef(c.resolution)
    }
    d.resolution = c.resolution
  } else ensure(!('resolution' in c), 'Only a resolved decision has a resolution')
  return d
}

export function review(t, c) {
  oneOf(c.kind, ['feedback', 'check', 'decision'], 'review')
  let data
  if (c.kind === 'check') data = checkJudgment(t, c)
  else if (c.kind === 'decision') data = decision(t, c)
  else {
    t.fields(c, ['id', 'kind', 'subject', 'text', 'challenge'])
    get(t.s, c.subject)
    data = { kind: 'feedback', subject: c.subject, text: string(c.text, 'Feedback') }
    if (c.challenge) {
      const r = get(t.s, c.challenge)
      ensure(
        [
          'formulation',
          'idea',
          'artifact',
          'anchor',
          'check',
          'bet',
          'outcome',
          'return',
          'settlement',
          'evidence',
        ].includes(r.type) || r.kind === 'check',
        'Challenge a specific version or check judgment',
      )
      data.challenge = c.challenge
    }
  }
  t.append('judgment', c.id, data)
}

export function guard(s, b, disposition) {
  const p = binding(s, b.problem.id, true),
    o = outcome(s, b.id)
  ensure(o && !settled(s, b.id), 'An open Bet with an outcome is required')
  ensure(
    !o.source?.late,
    'A late result is historical. Open a replacement Bet and check the candidate again.',
  )
  const investigation = disposition === 'complete-investigation'
  const required = {
    accept: 'improvement',
    reverify: 'reassessment',
    'complete-investigation': 'investigation',
  }[disposition]
  ensure(required && b.purpose === required, 'Wrong disposition for a ' + b.purpose + ' Bet')
  ensure(
    same(s.current[p.id], b.problem) && same(s.selection[p.id], b.idea) && same(s.heads[p.id], b.baseline),
    'The formulation, selected Idea or baseline changed. Start a replacement Bet.',
  )
  const v = validity(s)
  for (const r of [b.problem, b.idea, ref(b), ref(o)]) v.requireRef(r)
  for (const n of b.inputs) v.requireRef(n.ref)
  const js = effective(s, b.id),
    relied = []
  for (const q of b.checks) {
    if (q.criterion) v.requireRef(q.criterion)
    const matches = js.filter((j) => j.check === q.id && same(j.candidate, o.candidate ?? null))
    ensure(
      matches.length === 1 && matches[0].verdict === 'pass' && matches[0].evidence.length,
      'A passing judgment with evidence is required for ' + q.id,
    )
    v.requireRef(ref(matches[0]))
    relied.push(matches[0].id)
  }
  if (investigation) return relied
  ensure(o.candidate, 'An outcome with a candidate is required')
  const candidate = get(s, o.candidate, 'artifact'),
    h = get(s, b.idea, 'idea')
  ensure(
    candidate.owner === p.id && candidate.id === p.output && same(candidate.producer, b),
    'Wrong candidate owner',
  )
  ensure(!v.challenges.has(key(o.candidate)), 'The candidate has an open challenge')
  const baseline = b.baseline && get(s, b.baseline, 'artifact').content
  const next = candidate.content
  if (baseline)
    ensure(
      (baseline.snapshot && next.snapshot) || (baseline.text && next.text),
      'Match the baseline representation with comparable text or an immutable snapshot',
    )
  if (baseline?.snapshot && baseline.snapshot === next.snapshot && baseline.text && next.text)
    ensure(baseline.text === next.text, 'The same immutable snapshot has conflicting text')
  const unchanged =
    baseline &&
    ((baseline.text && baseline.text === next.text) ||
      (baseline.snapshot && baseline.snapshot === next.snapshot))
  if (disposition === 'reverify') ensure(unchanged, 'Reverification requires unchanged content')
  else ensure(!unchanged, 'Unchanged content requires a reassessment')
  for (const criterion of current(s, p.id).criteria)
    ensure(
      b.checks.some((q) => same(q.criterion, s.current[criterion])),
      'The required criterion changed',
    )
  const returns = consumed(s, b, o.usedReturns)
  if (h.parts.length)
    ensure(
      b.checks.some((q) => q.integration),
      'Judge the integrated behavior separately',
    )
  for (const child of h.parts) {
    const r = returns.find((x) => x.child === child && x.use === 'part')
    ensure(r?.outcome === 'accepted' && r.result, 'Missing accepted part Return from ' + child)
    v.requireRef(ref(r))
  }
  for (const n of requiredNeeds(s, b, returns))
    ensure(
      candidate.needs.some((x) => equal(x, n)),
      'Missing exact candidate need ' + key(n.ref),
    )
  for (const n of candidate.needs) v.requireRef(n.ref)
  return relied
}

export function settleBet(t, c) {
  t.fields(c, ['id', 'bet', 'disposition', 'approved', 'judgments'])
  const s = t.s,
    b = liveBet(s, c.bet)
  ensure(outcome(s, b.id), 'Record an outcome, even for an unsuccessful attempt')
  const d = oneOf(
    c.disposition,
    ['accept', 'reverify', 'complete-investigation', 'reject', 'unresolved', 'supersede'],
    'disposition',
  )
  const data = {
    disposition: d,
    bet: b.id,
    reason: string(c.reason, 'Settlement reason'),
    judgments: ids(c.judgments ?? []),
  }
  for (const j of data.judgments) {
    const v = once(s, j, 'judgment')
    ensure(v.kind === 'check' && v.bet === b.id, 'Judgment belongs to a different Bet')
  }
  if (['accept', 'reverify', 'complete-investigation'].includes(d)) {
    ensure(c.approved === true, 'Explicit approval is required')
    const required = guard(s, b, d)
    if (c.judgments)
      ensure(equal([...data.judgments].sort(), [...required].sort()), 'Name the exact effective judgments')
    data.judgments = required
    data.approved = true
    if (d !== 'complete-investigation') s.heads[b.problem.id] = outcome(s, b.id).candidate
  }
  s.settlements[b.id] = t.append('settlement', c.id, data)
  if (['accept', 'reverify'].includes(d)) validity(s).requireRef(s.heads[b.problem.id])
}

export function returnResult(t, c) {
  t.fields(c, ['id', 'bet', 'use', 'destination', 'result', 'evidence', 'outcome'])
  const s = t.s,
    b = once(s, c.bet, 'bet'),
    p = binding(s, b.problem.id, true),
    seal = settled(s, b.id)
  ensure(p.parent && seal, 'A child Bet must be settled before returning')
  route(s, p.parent, p.returnTo)
  ensure(same(exact(c.destination), s.current[p.returnTo.anchor]), 'Return to the exact current destination')
  const o = outcome(s, b.id)
  const data = {
    child: p.id,
    bet: b.id,
    destination: c.destination,
    use: oneOf(c.use, ['part', 'evidence'], 'use'),
    outcome: oneOf(c.outcome, ['accepted', 'finding', 'unresolved'], 'Return outcome'),
    evidence: ids(c.evidence ?? []),
  }
  for (const eid of data.evidence) ensure(o.evidence.includes(eid), 'Use evidence from this child outcome')
  if (c.outcome === 'accepted') {
    ensure(
      ['accept', 'reverify'].includes(seal.disposition) && same(exact(c.result), o.candidate),
      'An accepted Return must identify its producing Bet and result',
    )
    validity(s).requireRef(c.result)
    data.result = c.result
  } else {
    ensure(!('result' in c), 'A finding or unresolved Return cannot convey an accepted result')
    if (c.outcome === 'finding')
      ensure(c.use === 'evidence' && data.evidence.length, 'Findings require evidence, never a required part')
  }
  t.append('return', c.id, data)
}
