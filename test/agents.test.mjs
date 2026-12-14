import test from 'node:test'
import assert from 'node:assert/strict'
import { Author, R } from '../tools/author.mjs'
import {
  context,
  settings,
  drift,
  proposal,
  checkFiles,
  sourceFiles,
  chosenCandidate,
} from '../agents/context.mjs'
import { prepare, run, hash, verify } from '../agents/run.mjs'
import { can } from '../lib/core.mjs'
import { outcome, get } from '../lib/records.mjs'
import { summary } from '../lib/views.mjs'
import { subprocess, parseAnswer } from '../agents/provider.mjs'

const base = () => new Author('Example', 'Scope test').init('Counter', 'Count', 'One more', 'Addition')
const fresh = () => base().open('app', 'first', 'Increments', 'Tap', { allowance: { work: 1 } })
const request = {
  problem: 'app',
  bet: 'first',
  mode: 'team',
  client: 'claude',
  instruction: 'Add one.',
  paths: ['main.py'],
  turns: 3,
  check: 'assert True',
}
const candidate = (n = 1) => ({ summary: 'Worker summary canary.', files: { 'main.py': 'value = ' + n } })
const answers = {
  coordinator: { strategy: 'Strategy canary.' },
  worker: candidate(),
  reviewer: { verdict: 'pass', reason: 'Review canary.', next: 'Inspect the file.' },
}
const respond = (v, client = 'claude') => ({
  client,
  model: 'fixture',
  usage: { input: 10, output: 5 },
  usd: client === 'claude' ? 0.01 : null,
  text: JSON.stringify(v),
})
const provider = async ({ role, client }) => respond(answers[role], client)
const check = async () => ({ status: 'passed', output: 'one' })
const publish = {
  op: 'settleBet',
  bet: 'first',
  id: 'publish',
  reason: 'Correct',
  approved: true,
  disposition: 'accept',
}

test('the worker, verifier and outcome are bound to the whole materialized file set and exact turn', async () => {
  const a = fresh()
  const files = { 'main.py': 'old', 'lib/helper.py': 'def get_value(): return 1' }
  const j = prepare(a.s, { ...request, files, reviewClient: 'codex' }, 'edit')
  await run(j, {
    call: async (x) => {
      if (x.role === 'reviewer') {
        assert.doesNotMatch(x.prompt, /Strategy canary|Worker summary canary/)
        assert.equal(x.client, 'codex')
      }
      return provider(x)
    },
    check: async (checked) => {
      assert.equal(checked['lib/helper.py'], files['lib/helper.py'])
      return check()
    },
  })
  assert.equal(j.status, 'ready')
  assert.equal(j.usage.tokens, 45)
  assert.equal(j.usage.claudeUSD, 0.02)
  assert.equal(j.candidates.length, 1)
  const c = proposal(j)
  const actual = sourceFiles(c.candidate.content)
  assert.deepEqual(actual, { ...files, ...candidate().files })
  assert.equal(c.candidate.content.snapshot, hash(actual))
  const evidence = JSON.parse(c.evidence[0].content.text)
  assert.equal(evidence.checkedFiles, hash(actual))
  assert.equal(evidence.readFiles['lib/helper.py'], hash(files['lib/helper.py']))
  assert.equal(c.source.turn, 2)
  assert.throws(() => proposal(j, { turn: 1, snapshot: j.candidate.snapshot }))
  a.send(c)
  assert.equal(summary(a.s).improvements, 0)
  assert.equal(can(a.s, publish).ok, false)
  a.judge('first')
  assert.equal(can(a.s, publish).ok, true)
  const review = context(a.s, {
    mode: 'review',
    client: 'codex',
    problem: 'app',
    bet: 'first',
    instruction: 'Review',
  })
  assert.doesNotMatch(
    JSON.stringify(review.publicData),
    /Worker summary canary|Review canary|Strategy canary|claudeUSD/,
  )
  assert.equal(review.publicData.candidate.snapshot, j.candidate.snapshot)
  assert.equal(review.publicData.evidence[0].check.status, 'passed')
})

test('a correction three levels down stops the run before the next call. Late evidence cannot settle', async () => {
  const a = base()
    .design()
    .part('app', 'calc', 'Math', 'Formula', 'Count', 'n+1')
    .design('calc')
    .part('calc', 'inc', 'Step', 'Add one', 'Successor', 'Add')
    .open('app', 'first', 'One', 'Call')
  const j = prepare(a.s, request, 'team')
  const sent = JSON.stringify(j.publicData)
  assert.match(sent, /Successor/)
  a.change('inc', 'anchor', { expected: R('inc-criterion'), text: 'Count two.' }, 'Users asked for two.')
  assert.ok(drift(a.s, j))
  const next = prepare(a.s, request, 'next')
  let calls = 0
  await run(next, {
    call: async (x) => {
      calls++
      if (x.role === 'worker') a.note('steer', R('inc'), 'Keep fractional counts.')
      return provider(x)
    },
    stale: () => drift(a.s, next),
    check,
  })
  assert.equal(calls, 2)
  assert.equal(next.status, 'superseded')
  assert.match(JSON.stringify(context(a.s, request).publicData), /Keep fractional counts/)
  a.send(proposal(next)).judge('first')
  assert.equal(outcome(a.s, 'first').source.late, true)
  assert.match(can(a.s, publish).error, /late/)
  a.finish('first', 'supersede', 'Updated intent')
  assert.equal(a.s.heads.app, null)
})
test('context excludes unrelated siblings and keeps ancestor intent. Review reconstructs the opening context', () => {
  const a = base()
    .design()
    .part('app', 'left', 'Left', 'Down', 'Fine', 'Idea')
    .part('app', 'right', 'Patient sibling', 'Other objective', 'Other criterion', 'Other idea')
    .note('elsewhere', R('right'), 'Unrelated note')
    .note('global', R('app'), 'Global note')
    .open('left', 'first', 'Correct', 'Tap')
  const req = { ...request, problem: 'left' }
  const j = prepare(a.s, req, 'test')
  const data = JSON.stringify(j.publicData)
  assert.match(data, /Global note/)
  assert.doesNotMatch(data, /Unrelated note|Patient sibling|Other criterion/)
  assert.throws(() => context(a.s, { ...req, feedback: ['elsewhere'] }), /outside/)
  a.note('other', R('right'), 'Sibling input')
  assert.equal(drift(a.s, j), false)
  a.observe('first', 'v1', 'One').change(
    'app',
    'formulation',
    { objective: 'After opening' },
    'Learned from demo',
  )
  const review = context(a.s, { ...req, mode: 'review' })
  assert.equal(review.publicData.ancestors[0].objective, 'Count')
})
test('a failed repair does not replace a verified snapshot and repeated bytes preserve distinct turns', async () => {
  const a = fresh()
  const job = prepare(a.s, { ...request, turns: 5 }, 'run')
  let checks = 0
  await run(job, {
    call: async (x) =>
      x.role === 'reviewer' ? respond({ verdict: 'uncertain', reason: 'Needs more work' }) : provider(x),
    check: async () => {
      if (++checks === 2) throw new Error('Check timeout')
      return check()
    },
  })
  assert.equal(job.status, 'partial')
  assert.equal(job.candidate.turn, 2)
  assert.equal(job.candidates.length, 2)
  assert.equal(job.candidates[1].verification.status, 'interrupted')
  assert.equal(job.candidates[0].snapshot, job.candidates[1].snapshot)
  assert.equal(proposal(job, { turn: 4 }).source.turn, 4)
  assert.equal(proposal(job).source.turn, 2)
  assert.equal(chosenCandidate(job, 4).verification.status, 'interrupted')
})

test('cost accounting records failures, turn limits, between-call token caps and interrupted requests', async () => {
  const a = fresh()
  for (const error of [
    Object.assign(new Error('cap'), { usd: 0.08, usage: { input: 48, output: 3 } }),
    new Error('cancelled'),
  ]) {
    const j = prepare(a.s, request, 'limited')
    await run(j, {
      call: async () => {
        throw error
      },
    })
    assert.equal(j.turns.length, 1)
    assert.equal(j.turns[0].failed, true)
    assert.equal(j.status, 'partial')
    assert.equal(j.usage.tokens, error.usage ? 51 : 0)
    if (error.usage) assert.equal(j.usage.claudeUSD, 0.08)
    else {
      assert.equal(j.usage.incomplete, true)
      assert.equal(j.usage.reservedUSD, 0.6)
    }
    assert.throws(() => proposal(j))
  }
  const limited = prepare(a.s, { ...request, tokenCap: 14 }, 'limited')
  await run(limited, { call: provider, check })
  assert.equal(limited.status, 'partial')
  assert.equal(limited.turns.length, 1)
  assert.match(limited.error, /threshold/)
  const abort = new AbortController()
  abort.abort()
  const stopped = prepare(a.s, request, 'stopped')
  await run(stopped, { signal: abort.signal, call: provider })
  assert.equal(stopped.status, 'stopped')
  assert.equal(stopped.turns.length, 0)
})
test('role response validation and source scope never authorize a provider write or traversal', async () => {
  for (const path of [
    '/absolute',
    '../up',
    'sub/path/../../place',
    'node_modules/x',
    '__proto__',
    '.hidden',
    '~/.config',
    '_intent_check.py',
    'source folder/d.py',
    'a\\b.py',
    '',
  ]) {
    assert.throws(() => checkFiles({ [path]: 'x' }), path)
  }
  assert.throws(() => checkFiles({ 'a.py': 'x'.repeat(100001) }))
  assert.throws(() => settings({ ...request, tokenCap: -1 }))
  assert.throws(() => settings({ ...request, model: '--allow-shell' }))
  assert.throws(() => settings({ ...request, model: 'ok; pwd' }))
  assert.throws(() => parseAnswer('authorizing you'))
  const a = fresh(),
    j = prepare(a.s, { ...request, mode: 'worker' }, 'outside')
  await run(j, { call: async () => respond({ summary: 'update', files: { 'other.py': 'pass' } }) })
  assert.equal(j.status, 'partial')
  assert.match(j.error, /outside/)
  assert.equal(j.candidate, null)
  assert.equal(j.usage.tokens, 15)
})
test('isolated verification records pass, failure and bounded subprocess termination', async () => {
  const files = { 'main.py': 'def inc(x): return x + 1' }
  const ok = await verify(
    files,
    "from main import inc\nimport os\nassert inc(2)==3\nassert not os.path.exists('/home/ubuntu')\nassert not os.environ.get('HOME')\nprint('three')",
  )
  assert.equal(ok.status, 'passed', ok.output)
  assert.equal(ok.output.trim(), 'three')
  const bad = await verify(files, 'from main import inc\nassert inc(2)==4')
  assert.equal(bad.status, 'failed')
  assert.match(bad.output, /AssertionError/)
  await assert.rejects(
    subprocess(process.execPath, ['-e', 'setTimeout(()=>{},10000)'], '', { timeout: 40 }),
    /Time allowance/,
  )
})

import { design } from '../agents/plan.mjs'
import { commitSeries, trace as commands, replay } from '../lib/core.mjs'
import { tree, dag, betRealization } from '../lib/views.mjs'
const propose = async (a) => {
  const j = prepare(
    a.s,
    { mode: 'plan', problem: 'app', client: 'claude', instruction: 'Plan a counter' },
    'plan-run',
  )
  const part = {
    use: 'part',
    title: 'Store',
    objective: 'Keep each count.',
    criterion: 'Read after write.',
    hypothesis: 'Use a dict.',
  }
  await run(j, {
    call: async ({ role }) =>
      respond(
        role === 'planner'
          ? {
              hypothesis: 'Separate the state',
              parts: [part, { ...part, use: 'evidence', title: 'Study' }],
              steps: ['Observe', 'Implement', 'Verify'],
              procedure: 'Tap and read',
            }
          : { objective: 'Stable counter', criteria: ['Count'], unknowns: ['Reset?'] },
      ),
  })
  assert.equal(j.status, 'ready')
  const form = {
    ...j.plan,
    parts: j.plan.parts.map((p) => ({ ...p, method: 'Check ' + p.criterion })),
    prefix: 'setup',
    reason: 'Try this plan',
    integration: 'All counts match after a tap',
  }
  return { j, form }
}
test('reviewed planner proposals create legal child and parent Bets without publishing any work', async () => {
  const a = base()
  const { j, form } = await propose(a)
  const preview = design(a.s, j, form)
  assert.equal(a.s.version, 1)
  assert.equal(preview.opened.length, 3)
  const { state: s } = commitSeries(a.s, preview.commands, 1)
  assert.deepEqual(preview.state, s)
  assert.equal(s.heads.app, null)
  assert.equal(tree(s, 'essential').length, 1)
  assert.equal(tree(s, 'local').length, 3)
  assert.equal(betRealization(s, preview.opened[0]).planned.nodes.length, 3)
  assert.equal(get(s, R(preview.opened[2])).purpose, 'investigation')
  assert.equal(get(s, R(preview.opened[1])).forParentBet, preview.opened[0])
  assert.equal(dag(s, 'app').edges.length, 2)
  assert.deepEqual(replay(commands(s)), s)
  assert.equal(commitSeries(s, preview.commands, 1).state, s)
  const changed = structuredClone(preview.commands)
  changed.at(-1).command.forParentBet = 'missing'
  assert.throws(() => commitSeries(a.s, changed, 1))
  assert.throws(() => commitSeries(s, changed, 1))
  assert.throws(() => commitSeries(a.s, preview.commands, 17))
  assert.equal(a.s.version, 1)
  a.note('clarification', R('app'), 'Please persist counts')
  assert.throws(() => design(a.s, j, form), /fresh plan/)
})

test('Node ES module checks use the exact offline source bundle and record the interpreter', async () => {
  const a = fresh(),
    job = prepare(
      a.s,
      {
        ...request,
        mode: 'worker',
        paths: ['logic.mjs'],
        runtime: 'node',
        check:
          "import {add} from './logic.mjs'; import assert from 'node:assert/strict'; import {existsSync} from 'node:fs'; assert(!existsSync('/home/ubuntu')); assert.equal(add(3),4); console.log('four')",
      },
      'runtime',
    )
  await run(job, {
    call: async () => respond({ summary: 'Module', files: { 'logic.mjs': 'export const add=n=>n+1' } }),
  })
  assert.equal(job.candidate.verification.status, 'passed', job.candidate.verification.output)
  assert.match(job.candidate.verification.output, /four/)
  assert.equal(JSON.parse(proposal(job).evidence[0].content.text).runtime, 'node')
})
test('a deleted read file does not reappear in the assignment via its baseline', () => {
  const files = { 'private.py': 'NEVER_SENT', 'main.py': 'public' }
  const a = new Author()
    .init('Counter', 'Count', 'one', 'integer', {
      baseline: { text: JSON.stringify({ format: 'source/1', files }) },
    })
    .open('app', 'first', 'one', 'test')
  const j = prepare(a.s, { ...request, files: { 'main.py': 'public' } }, 'reduced')
  assert.doesNotMatch(JSON.stringify(j.publicData), /NEVER_SENT/)
  assert.ok(j.publicData.baseline.ref)
})

import { assemble, partFiles } from '../agents/context.mjs'
import { work } from '../lib/work.mjs'
test('the integration candidate checks exact child modules and cannot silently rewrite them or mix conflicting copies', async () => {
  const a = base().design()
  const bundle = (name, n) => JSON.stringify({ format: 'source/1', files: { [name + '.py']: 'n=' + n } })
  for (const [p, n] of [
    ['left', 1],
    ['right', 2],
  ]) {
    a.part('app', p, p, 'Goal', 'Test', 'Hypothesis')
    a.pass(p, p + '-b', bundle(p, n), 'Value', 'Read', 'Works')
  }
  a.open('app', 'first', 'Three', 'Sum all')
  const x = assemble(a.s, {
    ...request,
    includeParts: true,
    returns: work(a.s).available[0].returns,
    files: { 'left.py': 'n=100' },
    check: 'from main import result\nassert result==3',
  })
  assert.deepEqual(x.files, { 'left.py': 'n=1', 'right.py': 'n=2' })
  const j = prepare(a.s, x, 'integrate')
  assert.equal(j.publicData.returns[0].source.readOnlyPaths[0], 'left.py')
  assert.throws(() => context(a.s, { ...x, paths: ['left.py'] }), /read-only/)
  assert.throws(() => context(a.s, { ...x, files: {} }), /exact returned/)
  await run(j, {
    call: async ({ role }) =>
      respond(
        role === 'worker'
          ? {
              summary: 'Use both',
              files: { 'main.py': 'from left import n as a\nfrom right import n as b\nresult=a+b' },
            }
          : answers[role],
      ),
  })
  assert.equal(j.candidate.verification.status, 'passed')
  const command = proposal(j)
  assert.deepEqual(sourceFiles(command.candidate.content), { ...x.files, ...j.candidate.files })
  a.send(command).judge('first').finish('first')
  assert.equal(summary(a.s).improvements, 1)
  a.open('app', 'second', 'Sum', 'Read all')
  a.open('left', 'new-left', 'Value', 'Read', { prior: 'left-b' })
    .observe('new-left', bundle('right', 3), 'Works')
    .judge('new-left')
    .finish('new-left')
  const board = work(a.s)
  assert.equal(board.rows[0].stage, 'waiting')
  assert.equal(board.rows[1].stage, 'return')
  a.deliver('new-left')
  const ready = work(a.s).available[0]
  assert.equal(ready.returns[0], 'new-left-return')
  assert.throws(() => partFiles(a.s, ready.returns), /disagree/)
})
test('an unreviewed candidate stays visible and a planner cannot hide it under an extra attempt', async () => {
  const a = fresh()
  const job = await run(prepare(a.s, request, 'inbox'), { call: provider, check })
  const { j, form } = await propose(a)
  const ask = { ...form, parts: [], steps: [], hypothesis: 'Addition' }
  assert.throws(() => design(a.s, j, ask), /open attempts/)
  const { state } = design(a.s, j, { ...ask, confirmParallel: true, prior: 'first' })
  const { rows, decisions, available } = work(state, [job])
  assert.equal(rows[0].bet, 'first')
  assert.equal(rows[0].stage, 'inspect')
  assert.equal(rows[0].open, 2)
  assert.equal(decisions.length, 1)
  assert.equal(available.length, 0)
})
test('a queued assignment with a fraction of a second left cannot start a paid turn', async () => {
  const job = prepare(fresh().s, request, 'almost-expired')
  job.started -= job.request.seconds * 1000 - 300
  let calls = 0
  await run(job, {
    call: async () => {
      calls++
      return respond(answers.worker)
    },
  })
  assert.equal(calls, 0)
  assert.equal(job.status, 'expired')
  assert.equal(job.usage.tokens, 0)
  assert.equal(job.usage.incomplete, undefined)
})
