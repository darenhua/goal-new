import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { readFileSync, mkdtempSync, rmSync, writeFileSync, statSync, readdirSync, unlinkSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { Library } from '../local/store.mjs'
import { makeServer } from '../local/server.mjs'
import { Author, R } from '../tools/author.mjs'
import { replay } from '../lib/core.mjs'
import { outcome } from '../lib/records.mjs'

function temporary(t) {
  const dir = mkdtempSync(join(tmpdir(), 'rse-tests-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
const trace = () =>
  new Author('Source', 'Only a fixture')
    .init('Counter', 'Count', 'n+1', 'Use numbers')
    .open('app', 'first', 'One', 'Tap')
    .export()
const edit = (v = 2, id = 'feedback') => ({
  commandId: id + '-cmd',
  expectedVersion: v,
  command: { op: 'review', kind: 'feedback', id, subject: R('app'), text: 'Check edge cases' },
})
const req = {
  mode: 'worker',
  problem: 'app',
  bet: 'first',
  client: 'claude',
  paths: ['main.py'],
  instruction: 'Add one',
}
const assignment = { approved: true, expectedVersion: 2, runId: 'trial', request: req }
const answer = {
  client: 'claude',
  model: 'unit',
  usage: { input: 10, output: 10 },
  usd: 0.01,
  text: JSON.stringify({ summary: 'One', files: { 'main.py': 'n=1' } }),
}

test('two adapters see changes after multiple replacements, stale edits fail and locks protect writers', (t) => {
  const dir = temporary(t)
  const db = new Library(dir)
  const other = new Library(dir)
  const p = db.create({ trace: trace(), projectId: 'p' })
  const path = db.file('p')
  assert.equal(statSync(path).mode & 0o777, 0o600)
  other.apply('p', edit())
  other.apply('p', edit(3, 'next'))
  assert.equal(db.load('p').state.version, 4)
  assert.equal(db.apply('p', edit()).replayed, true)
  assert.throws(() => db.apply('p', edit(2, 'stale')), /changed/)
  writeFileSync(path + '.lock', 'test')
  assert.throws(() => db.apply('p', edit(4, 'locked')), /lock/)
  unlinkSync(path + '.lock')
  assert.deepEqual(readdirSync(join(dir, 'projects')), ['p.json'])
  assert.equal(p.state.version, 2)
  assert.throws(() => db.load('../p'))
  assert.throws(() => db.create({ trace: { format: 'bad', commands: [] } }))
  assert.throws(() => other.create({ trace: trace(), projectId: 'p' }))
  const corrupt = JSON.parse(readFileSync(path))
  corrupt.state.version = 1
  writeFileSync(path, JSON.stringify(corrupt))
  assert.throws(() => db.load('p'), /disagree/)
  assert.equal(db.list()[0].unavailable, true)
})
test('CLI shares the store and exports an equivalent project, with exclusive source extraction', (t) => {
  const dir = temporary(t)
  const cli = (args, input) =>
    JSON.parse(
      execFileSync(process.execPath, ['cli.mjs', '--dir', dir, ...args], {
        encoding: 'utf8',
        input: input ? JSON.stringify(input) : '',
        stdio: 'pipe',
      }),
    )
  assert.equal(cli(['import', 'mine', '-'], trace()).id, 'mine')
  assert.equal(cli(['apply', 'mine', '-'], edit()).version, 3)
  assert.equal(cli(['read', 'mine', 'summary']).openFeedback, 1)
  assert.equal(cli(['list'])[0].version, 3)
  const db = new Library(dir)
  assert.deepEqual(replay(cli(['export', 'mine']).commands), db.load('mine').state)
  const target = join(dir, 'extracted')
  db.saveRun('mine', {
    id: 'demo',
    request: { files: { 'context/a.py': 'a=1' } },
    candidate: { files: { 'main.py': 'b=2' } },
  })
  assert.equal(cli(['extract', 'mine', 'demo', target]).files.length, 2)
  assert.equal(readFileSync(join(target, 'main.py'), 'utf8'), 'b=2')
  assert.throws(() => cli(['extract', 'mine', 'demo', target]))
})

async function local(t, options = {}) {
  const dir = temporary(t)
  const db = new Library(dir)
  db.create({ projectId: 'sample', trace: trace() })
  const server = makeServer({ dir, ...options })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    server.stopJobs()
    await new Promise((resolve) => server.close(resolve))
  })
  const base = 'http://127.0.0.1:' + server.address().port
  const token = (await (await fetch(base)).text()).match(/intent-session" content="([a-f0-9]+)"/)[1]
  async function api(path, body = null, status = 200, headers = {}) {
    const res = await fetch(base + '/api/projects/sample' + path, {
      headers: { origin: base, 'x-intent-session': token, 'content-type': 'application/json', ...headers },
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await res.json()
    assert.equal(res.status, status, path + ' · ' + (data.error ?? res.status))
    return data
  }
  async function done(id = 'trial') {
    for (let i = 0; i < 150; i++) {
      const [r] = await api('/runs/' + id)
      if (r.ended) return r
      await wait(10)
    }
    assert.fail('Run timed out')
  }
  return { db, api, base, token, done, dir, server }
}

test('loopback session, manual-only mode, optimistic version and explicit consent', async (t) => {
  const { api, base } = await local(t, { agents: false })
  await api('', null, 403, { 'x-intent-session': '' })
  await api('/apply', edit(), 403, { origin: 'https://unrelated.example' })
  await api('/runs', assignment, 400)
  await api('/apply', edit(1), 409)
  await api('/apply', edit())
  assert.equal((await api('/apply', edit())).replayed, true)
  for (const path of ['/.local/workspace', '/local/server.mjs', '/eval/run_veil.py', '/agents/provider.mjs'])
    assert.equal((await fetch(base + path)).status, 403)
  assert.equal((await fetch(base + '/ui/app.mjs')).status, 200)
})
test('dispatch requires approval, retries are idempotent on both sides of recording', async (t) => {
  let calls = 0
  const { api, done } = await local(t, {
    provider: async () => {
      calls++
      return answer
    },
  })
  const preview = await api('/preview', { request: req })
  assert.equal(preview.version, 2)
  assert.equal(calls, 0)
  await api('/runs', { ...assignment, approved: false }, 400)
  await api('/runs', { ...assignment, expectedVersion: 1 }, 409)
  await api('/runs', assignment, 202)
  const job = await done()
  assert.equal(job.status, 'ready')
  const record = { expectedVersion: 2, snapshot: job.candidate.snapshot, turn: job.candidate.turn }
  await api('/runs/trial/record', { ...record, turn: 3 }, 400)
  const { project } = await api('/runs/trial/record', record)
  assert.equal(outcome(project.state, 'first').source.late, false)
  assert.equal(project.state.heads.app, null)
  assert.equal((await api('/runs/trial/record', record)).replayed, true)
  assert.equal((await api('/runs', assignment)).id, 'trial')
  await api('/runs', { ...assignment, request: { ...req, instruction: 'Different' } }, 400)
  assert.equal(calls, 1)
})

test('only an explicit late record may retain a changed assignment, and it cannot be treated as fresh', async (t) => {
  const { api, done } = await local(t, { provider: async () => answer })
  await api('/runs', assignment, 202)
  const job = await done()
  await api('/apply', edit())
  const change = await api('/runs/trial')
  assert.ok(change[0].drift)
  const record = { expectedVersion: 3, turn: job.candidate.turn, snapshot: job.candidate.snapshot }
  await api('/runs/trial/record', record, 400)
  const { project } = await api('/runs/trial/record', { ...record, allowHistorical: true })
  assert.equal(outcome(project.state, 'first').source.late, true)
  const retry = await api('/runs/trial/record', record)
  assert.ok(retry.replayed)
})
test('a stopped run keeps exact prior work, one Problem cannot dispatch twice concurrently', async (t) => {
  let started
  const waitForStart = new Promise((resolve) => {
    started = resolve
  })
  const { api, done } = await local(t, {
    provider: ({ signal }) =>
      new Promise((resolve, reject) => {
        started()
        signal.addEventListener('abort', () => reject(new Error('Aborted')), { once: true })
      }),
  })
  await api('/runs', assignment, 202)
  await waitForStart
  await api('/runs', { ...assignment, runId: 'parallel' }, 400)
  await api('/runs/trial/stop', {})
  const stopped = await done()
  assert.equal(stopped.status, 'stopped')
  assert.equal(stopped.usage.incomplete, true)
  await api('/runs/trial/record', { expectedVersion: 2 }, 400)
})
test('prior run preview pins an exact proposed turn, including read-only files, and rejects unrelated history', async (t) => {
  const { api, done } = await local(t, { provider: async () => answer })
  await api('/runs', { ...assignment, request: { ...req, files: { 'helper.py': 'p=1' } } }, 202)
  await done()
  const opts = { ...req, priorRun: 'trial', priorTurn: 1 }
  const { publicData } = await api('/preview', { request: opts })
  assert.deepEqual(publicData.readFiles, { 'main.py': 'n=1', 'helper.py': 'p=1' })
  assert.match(publicData.handoff, /trial.*turn 1/)
  await api('/preview', { request: { ...opts, priorTurn: 4 } }, 400)
  await api('/preview', { request: { ...opts, problem: 'other' } }, 400)
  await api('/preview', { request: { ...opts, priorRun: 'lost' } }, 400)
  await api('/runs/trial/practice', {}, 400)
})

import { work } from '../lib/work.mjs'
function siblings() {
  const a = new Author('Queue', 'fixture').init('App', 'Add', 'One', 'Number').design()
  for (const p of ['counter', 'view', 'database']) a.part('app', p, p, 'Goal', 'Test', 'Hypothesis')
  a.open('app', 'parent', 'One', 'Tap')
  for (const p of ['counter', 'view', 'database'])
    a.open(p, 'b-' + p, 'One', 'Check', { forParentBet: 'parent' })
  return a
}
function envelope(a, slots = 1) {
  return {
    blockId: 'group',
    expectedVersion: a.s.version,
    seconds: 60,
    slots,
    requests: work(a.s).available.map((row) => ({
      ...req,
      problem: row.problem,
      bet: row.bet,
      returns: row.returns,
    })),
  }
}
test('reviewed batch saves every linked command together, and duplicate submissions create no new receipts', async (t) => {
  const { api } = await local(t)
  const c = edit()
  const series = [c, edit(3, 'later')].map(({ commandId, command }) => ({ commandId, command }))
  const first = { expectedVersion: 2, commands: series }
  await api(
    '/apply',
    { ...first, commands: [...series, { command: { op: 'bad' }, commandId: 'invalid' }] },
    400,
  )
  assert.equal((await api('')).state.version, 2)
  assert.equal((await api('/apply', first)).project.state.version, 4)
  assert.equal((await api('/apply', first)).replayed, true)
  assert.equal((await api('')).state.version, 4)
})
test('a bounded group runs only ready children up to its concurrency limit and preserves independent results', async (t) => {
  let active = 0,
    max = 0,
    calls = 0
  const { api, db } = await local(t, {
    provider: async () => {
      calls++
      max = Math.max(max, ++active)
      await wait(80)
      active--
      return answer
    },
  })
  const a = siblings()
  db.create({ projectId: 'group', trace: a.export() })
  const batch = envelope(a, 2)
  const url = '/../group'
  const preview = await api(url + '/plan-block', batch)
  assert.equal(preview.jobs.length, 3)
  assert.equal(calls, 0)
  await api(url + '/block', batch, 400)
  const start = { ...batch, approved: true }
  await api(url + '/block', { ...start, requests: [...start.requests, { ...req, bet: 'parent' }] }, 400)
  await api(url + '/block', { ...start, slots: 9 }, 400)
  assert.equal(calls, 0)
  await api(url + '/block', start, 202)
  assert.equal((await api(url + '/block', start)).replayed, true)
  await api(url + '/block', { ...start, seconds: 10 }, 400)
  let jobs
  for (let n = 0; n < 100; n++) {
    jobs = await api(url + '/runs')
    if (jobs.every((j) => j.ended)) break
    await wait(20)
  }
  assert.equal(max, 2)
  assert.equal(calls, 3)
  assert.equal(jobs.filter((j) => j.status === 'ready').length, 3)
  const board = work(a.s, jobs)
  assert.equal(board.available.length, 0)
  assert.equal(board.decisions.length, 3)
  assert.deepEqual(board.rows[0].missing, ['counter', 'view', 'database'])
  assert.equal(db.load('group').state.heads.app, null)
})
test('blocking an in-flight batch cancels queued work without paying for the remaining calls', async (t) => {
  let calls = 0,
    started
  const first = new Promise((resolve) => {
    started = resolve
  })
  const { api, db } = await local(t, {
    provider: ({ signal }) =>
      new Promise((resolve, reject) => {
        calls++
        started()
        signal.addEventListener('abort', () => reject(new Error('cancelled')))
      }),
  })
  const a = siblings()
  db.create({ projectId: 'batch', trace: a.export() })
  await api('/../batch/block', { ...envelope(a), approved: true }, 202)
  await first
  assert.equal((await api('/../batch/block/group/stop', {})).stopping, 3)
  for (let i = 0; i < 30 && db.runs('batch').some((j) => !j.ended); i++) await wait(10)
  assert.equal(calls, 1)
  assert.deepEqual(
    db.runs('batch').map((j) => j.status),
    ['stopped', 'stopped', 'stopped'],
  )
})

import { mkdirSync, symlinkSync } from 'node:fs'
import { sourceOf, fromGit } from '../local/source.mjs'
test('Git enrollment takes exactly selected committed files, rejects symlinks and leaves a dirty tree alone', (t) => {
  const dir = temporary(t)
  const repo = join(dir, 'repo')
  mkdirSync(repo)
  const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: 'pipe' })
  git('init', '-q', '-b', 'main')
  mkdirSync(join(repo, 'src'))
  const path = join(repo, 'src', 'counter.py')
  writeFileSync(path, 'n = 0\n')
  writeFileSync(join(repo, 'private.py'), 'PRIVATE_MARKER')
  symlinkSync('private.py', join(repo, 'symlink.py'))
  git('add', '.')
  git(
    '-c',
    'user.name=Fixture',
    '-c',
    'user.email=fixture@example.invalid',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-qm',
    'Fixture',
  )
  writeFileSync(path, 'n = 12\n')
  const dirty = git('status', '--porcelain')
  const recipe = {
    objective: 'Count',
    hypothesis: 'Use an integer',
    criteria: ['Tap adds one'],
    paths: ['src/counter.py'],
  }
  const doc = fromGit(repo, recipe)
  const state = replay(doc.commands)
  assert.deepEqual(sourceOf(state, 'root'), { 'src/counter.py': 'n = 0\n' })
  assert.equal(doc.commands[0].command.baseline.uri, 'git:' + git('rev-parse', 'HEAD').trim())
  assert.doesNotMatch(JSON.stringify(doc), /PRIVATE_MARKER|n = 12/)
  assert.throws(() => fromGit(repo, { ...recipe, paths: ['symlink.py'] }), /regular file/)
  assert.throws(() => fromGit(repo, { ...recipe, paths: ['missing.py'] }))
  const cli = (args, input) =>
    JSON.parse(
      execFileSync(process.execPath, ['cli.mjs', '--dir', join(dir, 'db'), ...args], {
        encoding: 'utf8',
        input: input ? JSON.stringify(input) : '',
        stdio: 'pipe',
      }),
    )
  assert.equal(cli(['from-git', 'demo', repo, '-'], recipe).id, 'demo')
  const out = join(dir, 'extract')
  assert.equal(cli(['source', 'demo', 'root', out]).files.length, 1)
  assert.equal(readFileSync(join(out, 'src', 'counter.py'), 'utf8'), 'n = 0\n')
  assert.equal(git('status', '--porcelain'), dirty)
  assert.equal(readFileSync(path, 'utf8'), 'n = 12\n')
})
import { prepare } from '../agents/run.mjs'
test('restart recovery is identical for queue admission, the run log and continuation from saved files', async (t) => {
  const { db, api } = await local(t)
  const state = db.load('sample').state
  const orphan = prepare(state, req, 'queued-before-restart')
  db.saveRun('sample', orphan)
  const batch = { blockId: 'fresh', expectedVersion: state.version, seconds: 60, slots: 1, requests: [req] }
  const preview = await api('/plan-block', batch)
  assert.equal(preview.jobs.length, 1)
  assert.equal(db.job('sample', orphan.id).status, 'interrupted')
  assert.equal(db.job('sample', orphan.id).usage.incomplete, undefined)
  const candidate = { files: { 'main.py': 'n=99' }, snapshot: 'saved', turn: 1 }
  const partial = {
    ...orphan,
    id: 'partial',
    status: 'checking',
    candidate,
    candidates: [candidate],
    events: [{ at: Date.now() }],
  }
  db.saveRun('sample', partial)
  const { publicData } = await api('/preview', { request: { ...req, priorRun: 'partial' } })
  assert.equal(publicData.readFiles['main.py'], 'n=99')
  assert.equal((await api('/runs/partial'))[0].status, 'interrupted')
  assert.equal(db.job('sample', 'partial').usage.incomplete, true)
  await api('/plan-block', batch, 400)
})

test('omitted paths stay private, cannot be written blind, and need a separate confirmation before recording', async (t) => {
  const { api, db } = await local(t, { provider: async () => answer })
  const a = new Author('Example')
    .init('Files', 'Start from tracked files', 'One', 'Number', {
      baseline: {
        text: JSON.stringify({
          format: 'source/1',
          files: { 'main.py': 'n=0', 'never-share.py': 'PRIVATE_CANARY' },
        }),
      },
    })
    .open('app', 'first', 'One', 'Read')
  const url = '/../private'
  db.create({ trace: a.export(), projectId: 'private' })
  const request = { ...req, files: { 'main.py': 'n=0' } }
  const preview = await api(url + '/preview', { request })
  assert.deepEqual(preview.omitted, ['never-share.py'])
  assert.doesNotMatch(JSON.stringify(preview.publicData), /never-share|PRIVATE_CANARY/)
  await api(url + '/preview', { request: { ...request, paths: ['main.py', 'never-share.py'] } }, 400)
  await api(url + '/runs', { ...assignment, request }, 202)
  for (let n = 0; n < 100; n++) {
    if ((await api(url + '/runs/trial'))[0].ended) break
    await wait(10)
  }
  const [done] = await api(url + '/runs/trial')
  assert.equal(done.status, 'ready')
  await api(url + '/runs/trial/record', { expectedVersion: 2 }, 400)
  assert.equal(db.load('private').state.version, 2)
  await api(url + '/runs/trial/record', { expectedVersion: 2, confirmOmissions: true })
  assert.equal(db.load('private').state.version, 3)
  const revision = { ...req, problem: 'app', bet: 'first', mode: 'review' }
  const review = await api(url + '/preview', { request: revision })
  assert.doesNotMatch(JSON.stringify(review.publicData), /PRIVATE_CANARY/)
})
test('superseded work still needs late-result approval even after public context returns to its previous value', async (t) => {
  const { db, api, done } = await local(t, { provider: async () => answer })
  await api('/runs', assignment, 202)
  const job = await done()
  const modified = { ...job, status: 'superseded', superseded: true }
  db.saveRun('sample', modified)
  const [visible] = await api('/runs/trial')
  assert.ok(visible.drift)
  const x = { ...req, priorRun: 'trial', files: { 'main.py': 'n=2' } }
  const { publicData } = await api('/preview', { request: x })
  assert.match(publicData.handoff, /edited files/)
  await api('/runs/trial/record', { expectedVersion: 2 }, 400)
  await api('/runs/trial/record', { expectedVersion: 2, allowHistorical: true })
  assert.equal(outcome(db.load('sample').state, 'first').source.late, true)
})

test('a coordinator question after a worker trial is visible and requires a reason to record without answering', async (t) => {
  const steps = [
    { action: 'probe', reason: 'Check a draft first', instruction: 'Propose one' },
    {
      action: 'ask',
      subject: 'contract@1',
      question: 'Do we count every tap?',
      reason: 'There is an unresolved exception.',
    },
  ]
  const { api, done } = await local(t, {
    provider: async ({ role }) =>
      role === 'lead' ? { ...answer, text: JSON.stringify(steps.shift()) } : answer,
  })
  await api(
    '/runs',
    { ...assignment, request: { ...req, mode: 'adaptive', turns: 4, check: 'assert True' } },
    202,
  )
  const job = await done()
  assert.equal(job.status, 'question')
  assert.equal(job.candidate.turn, 2)
  const path = '/runs/trial/record'
  const record = { expectedVersion: 2, snapshot: job.candidate.snapshot, turn: 2 }
  for (const questionReason of [undefined, ' ', null, true]) {
    const failure = await api(path, { ...record, questionReason }, 400)
    assert.match(failure.error, /question/)
  }
  const explanation = 'I am recording the failed trial to reject it against the original criteria.'
  const item = { ...record, questionReason: explanation }
  const result = await api(path, item)
  const o = outcome(result.project.state, 'first')
  assert.match(o.observation, /Do we count every tap/)
  assert.ok(o.observation.includes(explanation))
  assert.equal(result.project.state.heads.app, null)
  assert.equal((await api(path, item)).replayed, true)
  await api(path, { ...item, questionReason: 'Different' }, 400)
})
