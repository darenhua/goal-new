import {
  canonical,
  at,
  binding,
  current,
  ensure,
  fields,
  get,
  id,
  ids,
  key,
  list,
  once,
  oneOf,
  outcome,
  ref,
  selection,
  settled,
  string,
} from '../lib/records.mjs'
import { validity, betContext } from '../lib/validity.mjs'
import { feedback, dag } from '../lib/views.mjs'
import { questionTargets } from '../lib/questions.mjs'
export const modes = ['plan', 'worker', 'team', 'review', 'adaptive']
export const codingModes = ['worker', 'team', 'adaptive']
export function validatePath(path) {
  ensure(
    typeof path === 'string' &&
      path.length > 0 &&
      path.length <= 180 &&
      !['_intent_check.py', '_intent_check.mjs'].includes(path) &&
      path
        .split('/')
        .every(
          (k) =>
            /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(k) &&
            !(k in Object.prototype) &&
            !/^(__pycache__|node_modules)$/i.test(k),
        ),
    'Use a plain relative source path without hidden folders',
    [String(path)],
  )
  return path
}
export function checkFiles(files, allowed = null) {
  ensure(
    files &&
      typeof files === 'object' &&
      !Array.isArray(files) &&
      Object.getPrototypeOf(files) === Object.prototype,
    'Supply a file map',
  )
  let size = 0
  for (const [path, source] of Object.entries(files)) {
    validatePath(path)
    const pieces = path.split('/')
    for (let i = 1; i < pieces.length; i++)
      ensure(
        !Object.hasOwn(files, pieces.slice(0, i).join('/')),
        'A source file cannot also be a directory',
        [path],
      )
    ensure(!allowed || allowed.includes(path), 'The agent proposed a file outside the assignment', [path])
    ensure(typeof source === 'string' && !source.includes('\0'), 'Expected text files')
    size += new TextEncoder().encode(source).length
  }
  ensure(
    size <= 100000 && Object.keys(files).length <= 20,
    'At most 20 small text files and 100 KB of source per assignment',
  )
  return files
}
export function sourceFiles(content) {
  try {
    const data = JSON.parse(content?.text)
    return data.format === 'source/1' ? checkFiles(data.files) : {}
  } catch {
    return {}
  }
}
/** Assemble the read-only modules an operator asked to integrate. Previously
 * integrated files are replaced by the exact current child bytes. We cannot
 * silently pick a winner when two children provide different sources. */
export function partFiles(s, deliveries) {
  const files = {}
  for (const delivery of deliveries) {
    const r = once(s, delivery, 'return')
    if (r.use !== 'part' || r.outcome !== 'accepted') continue
    for (const [path, content] of Object.entries(sourceFiles(get(s, r.result).content))) {
      ensure(
        !Object.hasOwn(files, path) || files[path] === content,
        'Child modules disagree on ' + path + '. Resolve the conflict or integrate by reference.',
      )
      files[path] = content
    }
  }
  return checkFiles(files)
}
export function assemble(s, request) {
  if (!request.includeParts) return request
  const files = partFiles(s, request.returns)
  return { ...request, files: checkFiles({ ...request.files, ...files }) }
}
export function settings(x) {
  fields(
    x,
    [
      'problem',
      'mode',
      'bet',
      'client',
      'model',
      'reviewClient',
      'reviewModel',
      'instruction',
      'turns',
      'seconds',
      'cost',
      'feedback',
      'returns',
      'includeParts',
      'files',
      'paths',
      'check',
      'runtime',
      'priorRun',
      'priorTurn',
      'tokenCap',
      'notes',
    ],
    'Assignment',
  )
  const p = id(x.problem),
    mode = oneOf(x.mode, modes, 'assignment')
  const client = oneOf(x.client, ['claude', 'codex'], 'client')
  const reviewClient = oneOf(x.reviewClient ?? client, ['claude', 'codex'], 'review client')
  const paths = list(x.paths ?? []).map(validatePath)
  ensure(paths.length <= 20 && new Set(paths).size === paths.length, 'Choose up to 20 distinct write paths')
  if (codingModes.includes(mode)) ensure(paths.length, 'Choose a file the worker may change')
  const turns = x.turns ?? { plan: 2, review: 1, team: 3, worker: 1, adaptive: 6 }[mode]
  const seconds = x.seconds ?? 120,
    cost = x.cost ?? 0.6
  ensure(Number.isInteger(turns) && turns >= 1 && turns <= 7, 'Use one to seven model turns')
  if (mode === 'adaptive')
    ensure(turns >= 3, 'Allow at least three turns for a coordinator, worker and reviewer')
  ensure(Number.isInteger(seconds) && seconds >= 5 && seconds <= 900, 'Allow 5 to 900 seconds')
  ensure(Number.isFinite(cost) && cost >= 0.05 && cost <= 5, 'Claude cost cap must be between 0.05 and 5 USD')
  const files = checkFiles(x.files ?? {})
  if (x.includeParts != null)
    ensure(
      typeof x.includeParts === 'boolean' && codingModes.includes(mode),
      'Include child source only for coding assignments',
    )
  if (x.runtime != null) oneOf(x.runtime, ['python', 'node'], 'check runtime')
  if (x.check)
    ensure(
      typeof x.check === 'string' && new TextEncoder().encode(x.check).length <= 24000,
      'Provide a check up to 24 KB',
    )
  for (const model of [x.model, x.reviewModel])
    ensure(
      !model || (typeof model === 'string' && /^[A-Za-z0-9][a-zA-Z0-9_.:-]{0,79}$/.test(model)),
      'Unsupported model name',
    )
  if (x.priorRun) id(x.priorRun)
  if (x.priorTurn != null)
    ensure(
      x.priorRun && Number.isSafeInteger(x.priorTurn) && x.priorTurn > 0,
      'Select a previous run and turn',
    )
  if (x.tokenCap != null)
    ensure(Number.isSafeInteger(x.tokenCap) && x.tokenCap >= 1, 'Supply a positive token threshold')
  if (x.notes) string(x.notes)
  return {
    ...x,
    problem: p,
    mode,
    client,
    reviewClient,
    paths,
    turns,
    seconds,
    cost,
    instruction: string(x.instruction, 'Agent instruction'),
    files,
    returns: ids(x.returns ?? []),
    feedback: ids(x.feedback ?? []),
  }
}

/** Only this public context crosses the provider boundary. There are no live
 * filesystem paths, account metadata, comparator answers or raw state deltas. */
export function context(s, request) {
  const x = settings(request),
    p = binding(s, x.problem, true)
  const v = validity(s)
  const bet = x.bet ? once(s, x.bet, 'bet') : null
  if (x.mode !== 'plan') ensure(bet && bet.problem.id === p.id, 'Pick a Bet for this Problem')
  if (bet) ensure(bet.problem.id === p.id, 'Wrong Problem for this Bet')
  const review = x.mode === 'review'
  const actual = bet && outcome(s, bet.id)
  if (review) ensure(actual, 'Record an outcome to review')
  else if (bet) {
    ensure(!actual && !settled(s, bet.id), 'Select an open Bet without an outcome')
    const current = betContext(s, bet, v)
    ensure(current.ok, 'Bet context changed. Open a replacement before assigning work.', current.problems)
  }
  const f = get(s, bet?.problem ?? s.current[p.id]),
    h = get(s, bet?.idea ?? s.selection[p.id])
  // Historical reviews use the original Problem and opening reduction.
  // Exact Returns consumed later are materialized directly from the Outcome.
  const graph = review ? at(s, bet.openedAt) : s
  const constraints = (problem) => problem.criteria.map((k) => current(graph, k))
  const ancestors = []
  let father = p.parent
  while (father) {
    const parent = current(graph, father)
    ancestors.unshift({
      problem: ref(parent),
      title: parent.title,
      objective: parent.objective,
      criteria: constraints(parent),
    })
    father = binding(s, father).parent
  }
  const criteria = f.criteria.map((cid) =>
    get(s, bet?.checks.find((c) => c.criterion?.id === cid)?.criterion ?? graph.current[cid]),
  )
  const chosen = review ? actual.usedReturns : x.returns
  const mounted = x.includeParts ? partFiles(s, chosen) : {}
  for (const [path, source] of Object.entries(mounted)) {
    ensure(x.files[path] === source, 'Inspect the exact returned source for ' + path + ' before coding')
    ensure(
      !x.paths.includes(path),
      'Remove ' + path + ' from writable files to use this read-only child module',
    )
  }
  const evidenceFor = (r) => {
    const record = once(s, r, 'evidence')
    if (record.id.endsWith('-record')) {
      try {
        const { snapshot, checkSource, check, checkedFiles, practice, runtime } = JSON.parse(
          record.content.text,
        )
        if (snapshot && check !== undefined)
          return {
            snapshot,
            checkSource,
            check,
            checkedFiles,
            runtime: runtime ?? 'python',
            ...(practice ? { practice } : {}),
          }
      } catch {}
    }
    return { id: record.id, observation: record.content }
  }
  const required = new Set()
  const returns = chosen.map((rid) => {
    const r = once(s, rid, 'return')
    ensure(
      (r.use === 'part' ? h.parts : h.investigations).includes(r.child),
      'Return is outside this reduction',
    )
    if (!review) v.requireRef(ref(r))
    if (r.use === 'part' && !review) {
      ensure(!required.has(r.child), 'Choose just one Return per required child', [r.child])
      required.add(r.child)
    }
    const source = r.result ? get(s, r.result).content : null
    const included =
      x.includeParts && r.use === 'part' && r.outcome === 'accepted' ? Object.keys(sourceFiles(source)) : []
    return {
      delivery: r,
      source: included.length ? { readOnlyPaths: included, snapshot: source.snapshot ?? null } : source,
      evidence: r.evidence.map(evidenceFor),
    }
  })
  const fb = feedback(s)
  const requested = new Set([...x.feedback, ...(bet?.feedback ?? [])])
  const relevant = new Set([p.id, ...ancestors.map((a) => a.problem.id)])
  // Steering is visible along the selected reduction, never by global search.
  const pending = [...h.parts, ...h.investigations]
  for (let i = 0; i < pending.length; i++) {
    const child = pending[i]
    if (relevant.has(child)) continue
    relevant.add(child)
    const q = selection(graph, child)
    pending.push(...q.parts, ...q.investigations)
  }
  for (const fid of requested)
    ensure(
      fb.some((row) => row.feedback.id === fid && (relevant.has(row.problem) || bet?.feedback.includes(fid))),
      'Feedback outside this Problem and its selected context',
    )
  const intent = fb
    .filter((row) => requested.has(row.feedback.id) || (row.open && relevant.has(row.problem)))
    .map(({ feedback, decisions }) => ({ feedback, decisions }))
  const baseline = bet ? bet.baseline : s.heads[p.id]
  const pins = { problem: ref(f), idea: ref(h), baseline, criteria: criteria.map(ref), returns: chosen }
  const inputs = (bet?.inputs ?? []).map((n) => get(s, n.ref))
  const children = pending.map((k) => {
    const parent = graph.bindings[k].parent
    const idea = parent === p.id ? h : selection(graph, parent)
    const problem = current(graph, k)
    return {
      parent,
      problem,
      criteria: constraints(problem),
      idea: selection(graph, k),
      relation: idea.parts.includes(k) ? 'AND' : 'EVIDENCE',
    }
  })
  const specId = graph.bindings[p.id].spec
  const spec = specId ? current(graph, specId) : null
  const base = baseline ? get(s, baseline).content : null
  // An omitted source file must not reappear via the baseline bundle. The
  // baseline identity remains pinned even when its bytes aren't sent.
  const baselinePaths = Object.keys(sourceFiles(base))
  // Even withheld filenames stay local. Prevent an invisible overwrite and
  // show omissions to the operator before recording a narrower candidate.
  const omitted = review ? [] : baselinePaths.filter((k) => !Object.hasOwn(x.files, k))
  for (const path of omitted)
    ensure(!x.paths.includes(path), 'Supply ' + path + ' before requesting changes to that baseline file')
  const baselineView = baselinePaths.length ? { ref: baseline, snapshot: base.snapshot ?? null } : base
  const publicData = {
    instruction: x.instruction,
    ancestors,
    formulation: f,
    idea: h,
    criteria,
    children,
    bet,
    inputs,
    spec: spec ? { content: spec.content, anchors: spec.anchors.map((r) => get(s, r)) } : null,
    steps: dag(graph, p.id).steps,
    intent,
    baseline: baselineView,
    returns,
    readFiles: x.files,
    writePaths: x.paths,
    publicCheck: x.check || null,
    ...(x.check ? { checkRuntime: x.runtime ?? 'python' } : {}),
  }
  if (x.notes) publicData.handoff = x.notes
  if (review) {
    publicData.outcome = {
      candidate: actual.candidate ?? null,
      usedReturns: actual.usedReturns,
      actualSteps: actual.actualSteps,
    }
    publicData.candidate = actual.candidate ? get(s, actual.candidate).content : null
    publicData.evidence = actual.evidence.map(evidenceFor)
  }
  return { version: s.version, pins, request: x, publicData, omitted }
}

// Another clarification may change context without removing this exact
// target. Preserve the question, but never reuse an old assignment approval.
export function canAnswerHere(s, job) {
  if (!job?.question || job.status !== 'question' || !job.ended) return false
  try {
    return questionTargets(context(s, job.request).publicData).includes(key(job.question.subject))
  } catch {
    return false
  }
}

export function drift(s, job) {
  if (job.superseded === true) return true
  try {
    const now = context(s, job.request)
    return canonical(now.publicData) !== canonical(job.publicData)
  } catch {
    return true
  }
}

export function chosenCandidate(job, turn = null, snapshot = null) {
  const candidates = job.candidates ?? [job.candidate].filter(Boolean)
  const candidate =
    turn != null
      ? candidates.find((c) => c.turn === turn)
      : snapshot
        ? candidates.find((c) => c.snapshot === snapshot)
        : job.candidate
  ensure(
    candidate && (!snapshot || candidate.snapshot === snapshot),
    'Select a saved candidate by its exact turn and snapshot',
  )
  return candidate
}
export function materialized(job, candidate = job.candidate) {
  return checkFiles({ ...job.request.files, ...candidate.files })
}
export function proposal(job, { late = false, snapshot = null, turn = null, questionReason = null } = {}) {
  const { request: x } = job
  const candidate = chosenCandidate(job, turn, snapshot)
  ensure(x.bet && candidate, 'The run has no candidate')
  const check = candidate.verification
  const review = candidate.review ?? null
  const source = {
    run: job.id,
    version: job.version,
    turn: candidate.turn,
    context: job.contextHash,
    status: job.status,
    late: late || job.superseded === true,
  }
  const notes = [
    candidate.summary,
    check
      ? 'Local ' + (x.runtime === 'node' ? 'Node' : 'Python') + ' check ' + check.status
      : 'No local test was executed.',
    review
      ? 'Reviewer suggested ' + review.verdict + '. ' + review.reason
      : 'No completed reviewer assessment.',
  ]
  if (job.question) {
    notes.push(
      'The coordinator stopped with a question on ' + key(job.question.subject) + '. ' + job.question.text,
    )
    if (!source.late) {
      string(questionReason, 'Explain why this question can remain unanswered for this outcome')
      notes.push('Operator decision · ' + questionReason)
    }
  }
  const practice = candidate.practice
  if (practice)
    notes.push(
      practice.reply.confirmed
        ? 'HTTP practice confirmed this file.'
        : 'HTTP practice reported a mismatch at ' + practice.reply.errors.join(', ') + '.',
    )
  return {
    op: 'recordOutcome',
    id: job.id + '-outcome',
    bet: x.bet,
    source,
    observation: notes.join('\n'),
    usedReturns: job.pins.returns,
    candidate: {
      content: {
        text: canonical({ format: 'source/1', files: materialized(job, candidate) }),
        snapshot: candidate.snapshot,
      },
    },
    evidence: [
      {
        id: job.id + '-record',
        description: 'Coding run ' + job.id + ' · ' + candidate.snapshot.slice(0, 18),
        content: {
          text: JSON.stringify(
            {
              snapshot: candidate.snapshot,
              practice,
              source,
              pins: job.pins,
              error: job.error ?? null,
              checkedFiles: candidate.checkedFiles,
              readFiles: job.readHashes,
              proposedPaths: Object.keys(candidate.files),
              requestedPaths: x.paths,
              checkSource: x.check || null,
              runtime: x.runtime ?? 'python',
              check,
              review,
              ...(job.decisions ? { decisions: job.decisions } : {}),
              ...(job.question
                ? { question: job.question, questionReason: source.late ? null : questionReason }
                : {}),
              usage: job.usage,
              turns: job.turns.map(({ role, client, model, usage, failed }) => ({
                role,
                client,
                model,
                usage,
                failed,
              })),
            },
            null,
            2,
          ),
        },
      },
    ],
    spent: {
      work: job.usage.tokens,
      reviews: job.turns.filter((t) => t.role === 'reviewer').length + Number(Boolean(practice)),
    },
  }
}
