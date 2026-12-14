/** Compose a proposal using public operations. Only the operator can save it.
 * The intake run remains outside the scientific store. A cited decision records
 * the user's reasoning, and later commands refer to that decision. */
import { commit } from '../lib/core.mjs'
import { all, binding, current, ensure, get, settled, ref, same, selection, string } from '../lib/records.mjs'
import { drift } from './context.mjs'

export function design(
  state,
  job,
  {
    prefix,
    hypothesis,
    procedure,
    parts,
    steps,
    reason,
    integration,
    open = true,
    selected = true,
    confirmParallel = false,
    prior = null,
  },
) {
  ensure(
    job.plan && job.request.mode === 'plan' && job.ended && !drift(state, job),
    'Start a fresh plan for the current context',
  )
  const p = job.request.problem
  const parent = binding(state, p, true)
  const h = selection(state, p)
  const outstanding = all(state, 'bet').filter((b) => b.problem.id === p && !settled(state, b.id))
  if (open && selected && outstanding.length)
    ensure(
      confirmParallel === true,
      'Review existing open attempts before adding a parallel Bet',
      outstanding.map((b) => b.id),
    )
  ensure(parts.length <= 5 && steps.length <= 30, 'Choose up to five children and thirty plan steps.')
  const commands = [],
    opened = [],
    created = []
  const named = (k) => prefix + '-' + k
  let s = state
  function send(command) {
    const commandId = named('op' + (commands.length + 1))
    s = commit(s, command, s.version, commandId).state
    commands.push({ command, commandId })
  }
  const decision = named('decision')
  send({
    op: 'review',
    kind: 'decision',
    subject: ref(current(s, p)),
    id: decision,
    source: ref(h),
    reason: string(reason, 'Rationale') + ' · Plan ' + job.id + ' · ' + job.contextHash,
  })
  const basis = [{ id: decision, rev: 1 }]
  const revise = (kind, expected, data) =>
    send({ op: 'revise', problem: p, kind, expected, reason, basis, ...data })
  const idea = named('idea')
  const useCurrent = h.hypothesis === hypothesis
  if (!useCurrent) {
    send({
      op: 'addIdea',
      problem: p,
      id: idea,
      hypothesis,
      parts: h.parts,
      investigations: h.investigations,
      basis,
    })
    if (selected) revise('selection', ref(h), { idea: s.current[idea] })
  }
  if (!selected) {
    ensure(!useCurrent, 'Edit the hypothesis or keep the current Idea selected.')
    return { commands, opened, created, state: s }
  }
  const control = (role, newElements, text) => {
    if (!newElements.length) return
    const prior = parent[role] ? current(s, parent[role]) : null
    revise(role, prior ? ref(prior) : null, {
      id: prior?.id ?? named(role),
      anchors: [...(prior?.anchors.map((r) => r.id) ?? []), ...newElements],
      content: prior?.content ?? { text },
    })
  }
  const slots = parts.map((part, i) => ({
    id: named('slot' + i),
    kind: 'design',
    text: part.title + ' · ' + part.criterion,
  }))
  control('spec', slots, current(s, p).objective)
  const existing = parent.dag ? current(state, parent.dag).anchors.map((r) => get(state, r)) : []
  const prerequisites = new Set(existing.flatMap((a) => a.after ?? []))
  const leaves = existing.map((a) => a.id).filter((k) => !prerequisites.has(k))
  const planned = steps.map((text, i) => ({
    id: named('step' + i),
    text,
    kind: 'step',
    unit: 'other',
    after: i ? [named('step' + (i - 1))] : leaves,
  }))
  control('dag', planned, procedure)
  for (const [i, part] of parts.entries()) {
    const child = named('child' + i)
    send({
      op: 'decompose',
      id: child,
      parent: p,
      title: part.title,
      objective: part.objective,
      criteria: [{ id: named('criterion' + i), text: part.criterion }],
      idea: { id: named('idea' + i), hypothesis: part.hypothesis },
      expected: s.selection[p],
      retention: 'retained',
      use: part.use,
      returnTo: { anchor: slots[i].id, kind: 'design' },
      basis,
      reason,
    })
    created.push(child)
  }
  function bet(problem, id, method, options = {}) {
    const local = current(s, problem),
      idea = selection(s, problem)
    const checks = local.criteria.map((cid, i) => ({
      id: id + '-q' + i,
      criterion: s.current[cid],
      expectation: current(s, cid).text,
      method,
    }))
    if (idea.parts.length)
      checks.push({
        id: id + '-integration',
        integration: true,
        expectation: string(integration, 'Integrated behavior'),
        method,
      })
    const previous = all(s, 'bet').filter((b) => b.problem.id === problem)
    const origin =
      problem === p && prior
        ? { kind: 'follow-up', priorBet: prior, reason }
        : previous.length
          ? { kind: 'independent', reason }
          : { kind: 'initial' }
    send({
      op: 'openBet',
      id,
      problem,
      hypothesis: idea.hypothesis,
      procedure: method,
      origin,
      purpose: 'improvement',
      checks,
      basis,
      ...options,
    })
    opened.push(id)
  }
  if (open) {
    const owner = named('parent-bet')
    bet(p, owner, procedure, { plannedSteps: planned.map((a) => s.current[a.id]) })
    for (const [i, child] of created.entries()) {
      const item = parts[i]
      bet(child, named('bet' + i), item.method, {
        purpose: item.use === 'part' ? 'improvement' : 'investigation',
        forParentBet: owner,
      })
    }
  }
  return { commands, opened, created, state: s }
}
