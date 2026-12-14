// Fixture authoring helpers. They send ordinary commands and have no privileged write path.
import { commit, empty, trace } from '../lib/core.mjs'
import { all, ref, get, selection, once, outcome } from '../lib/records.mjs'
export const R = (id, rev = 1) => ({ id, rev })
export const required = (ref, head = 'current') => ({ ref, head })

export class Author {
  constructor(name, description) {
    this.name = name
    this.description = description
    this.s = empty()
    this.marks = []
  }
  send(c) {
    try {
      this.s = commit(this.s, c, this.s.version, 'doc-' + (this.s.version + 1)).state
    } catch (e) {
      console.error('At command ' + (this.s.version + 1), c.op, c.id || c.kind, e.message, e.details)
      throw e
    }
    return this
  }
  mark(title, note, problem = 'app', bet = null) {
    this.marks.push({ version: this.s.version, title, note, problem, bet })
    return this
  }
  init(title, objective, text, hypothesis, extra = {}) {
    return this.send({
      op: 'init',
      id: 'app',
      output: 'app-out',
      title,
      objective,
      criteria: [{ id: 'contract', text }],
      idea: { id: 'app-design', hypothesis },
      ...extra,
    })
  }
  change(p, kind, values, reason, basis = []) {
    const s = this.s
    const expected =
      kind === 'selection' || kind === 'idea'
        ? s.selection[p]
        : ['spec', 'dag'].includes(kind)
          ? (s.current[s.bindings[p][kind]] ?? null)
          : s.current[p]
    return this.send({ op: 'revise', problem: p, kind, expected, ...values, reason, basis })
  }
  design(p = 'app', text = 'Integrate the exact compatible parts into the counter.') {
    return this.change(
      p,
      'spec',
      {
        content: { text },
        anchors: [
          { id: p + '-design-slot', text: 'Integrate what this investigation or component establishes.' },
        ],
      },
      'Specify where child contributions return',
    )
  }
  part(parent, name, title, goal, criterion, hypothesis, options = {}) {
    const {
      use = 'part',
      retention = 'retained',
      essential = false,
      criterionId = name + '-criterion',
      idea = name + '-idea',
      basis = [],
      returnTo = { kind: 'design', anchor: parent + '-design-slot' },
    } = options
    this.send({
      op: 'decompose',
      id: name,
      title,
      parent,
      objective: goal,
      criteria: [{ id: criterionId, text: criterion }],
      output: name + '-out',
      idea: { id: idea, hypothesis },
      reason: 'Separate ' + title + ' from its parent',
      basis,
      use,
      retention,
      returnTo,
      expected: this.s.selection[parent],
    })
    if (essential)
      this.change(
        name,
        'essential',
        { essential: true },
        'Keep ' + title + ' visible as a product responsibility',
      )
    return this
  }
  idea(p, id, hypothesis, select = true, parts = [], investigations = [], basis = []) {
    this.send({ op: 'addIdea', id, problem: p, hypothesis, parts, investigations, basis })
    if (select) this.select(p, id, 'Try ' + hypothesis, basis)
    return this
  }
  select(p, id, reason, basis = []) {
    return this.change(p, 'selection', { idea: this.s.current[id] }, reason, basis)
  }
  open(p, id, hypothesis, method, options = {}) {
    const s = this.s,
      h = selection(s, p),
      f = get(s, s.current[p])
    const { prior, why = 'Test the revised approach', origin, checks, ...rest } = options
    const existing = all(s, 'bet').filter((b) => b.problem.id === p)
    return this.send({
      op: 'openBet',
      id,
      problem: p,
      purpose: 'improvement',
      hypothesis,
      procedure: method,
      origin:
        origin ??
        (prior
          ? { kind: 'follow-up', priorBet: prior, reason: why }
          : existing.length
            ? { kind: 'independent', reason: why }
            : { kind: 'initial' }),
      checks:
        checks ??
        f.criteria.map((cid, i) => ({
          id: id + '-q' + i,
          criterion: s.current[cid],
          expectation: hypothesis,
          method,
          integration: h.parts.length > 0,
        })),
      ...rest,
    })
  }
  observe(bet, text, observation, options = {}) {
    const { returns = [], extraNeeds = [], candidate, evidence, ...other } = options
    const c = {
      op: 'recordOutcome',
      id: bet + '-obs',
      bet,
      observation,
      evidence: evidence ?? [
        { id: bet + '-e', description: 'Observation for ' + bet, content: { text: observation } },
      ],
      usedReturns: returns,
      ...other,
    }
    if (text !== null) c.candidate = candidate ?? { content: { text }, needs: extraNeeds }
    return this.send(c)
  }
  judge(bet, verdict = 'pass', reason) {
    const o = outcome(this.s, bet)
    for (const [i, c] of once(this.s, bet, 'bet').checks.entries())
      this.send({
        op: 'review',
        kind: 'check',
        id: bet + '-j' + i,
        bet,
        check: c.id,
        candidate: o.candidate ?? null,
        verdict,
        evidence: o.evidence,
        reason: reason ?? o.observation,
      })
    return this
  }
  finish(
    bet,
    disposition = 'accept',
    reason = 'Behavior matches the planned observation and advances the goal.',
  ) {
    return this.send({ op: 'settleBet', bet, id: bet + '-s', approved: true, reason, disposition })
  }
  deliver(bet, use = 'part', out = 'accepted', id = bet + '-return') {
    const p = once(this.s, bet, 'bet').problem.id,
      b = this.s.bindings[p],
      o = outcome(this.s, bet)
    return this.send({
      op: 'returnResult',
      id,
      bet,
      destination: this.s.current[b.returnTo.anchor],
      use,
      outcome: out,
      evidence: o.evidence,
      ...(out === 'accepted' ? { result: o.candidate } : {}),
    })
  }
  pass(p, bet, text, expectation, method, observation, options = {}, out = {}) {
    this.open(p, bet, expectation, method, options).observe(bet, text, observation, out).judge(bet)
    if (options.purpose === 'reassessment')
      this.finish(bet, 'reverify', 'Same content, checked with the new dependency pins.')
    else this.finish(bet)
    if (this.s.bindings[p].parent)
      this.deliver(bet, selection(this.s, this.s.bindings[p].parent).parts.includes(p) ? 'part' : 'evidence')
    return this
  }
  note(id, subject, text, challenge = null) {
    return this.send({
      op: 'review',
      kind: 'feedback',
      id,
      subject,
      text,
      ...(challenge ? { challenge } : {}),
    })
  }
  diagnose(id, feedback, source, reason) {
    return this.send({
      op: 'review',
      kind: 'decision',
      subject: R(feedback),
      id,
      feedback,
      source,
      reason,
      disposition: 'correct',
    })
  }
  resolve(feedback, correctiveBets, reason, resolution = this.s.heads.app) {
    return this.send({
      op: 'review',
      kind: 'decision',
      id: feedback + '-resolved',
      subject: R(feedback),
      feedback,
      correctiveBets,
      reason,
      resolution,
      disposition: 'resolved',
    })
  }
  export() {
    return {
      format: 'rse-trace/0.8',
      name: this.name,
      description: this.description,
      marks: this.marks,
      commands: trace(this.s),
    }
  }
}
