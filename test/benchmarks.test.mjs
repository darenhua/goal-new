import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { existsSync, mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { Library } from '../local/store.mjs'
import { Benchmarks, benchmarkArgs } from '../local/benchmarks.mjs'
import { failedClient, labFixture } from './client-fixture.mjs'
import { replay } from '../lib/core.mjs'
import { summary } from '../lib/views.mjs'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'local-lab-'))
  const store = new Library(dir)
  const env = labFixture(dir)
  const lab = new Benchmarks(store, true, env)
  t.after(async () => {
    await lab.shutdown()
    rmSync(dir, { recursive: true, force: true })
  })
  return { lab, store, env }
}
const plan = { mode: 'team', index: 0, paired: false }
const id = 'trial-123456789abcdeffff'
const request = { id, plan, approved: 'provider' }
test('local lab has a fixed public task catalog, no path overrides and explicit provider admission', async (t) => {
  const { lab, store, env } = fixture(t)
  const disabled = new Benchmarks(store, false, env)
  await assert.rejects(disabled.start(request))
  const catalog = await lab.catalog()
  assert.equal(catalog.length, 50)
  assert.equal(catalog[0].protocol, 'AB|C')
  assert.doesNotMatch(JSON.stringify(catalog), /"(?:target|seed|values|hint|hash|files|answer)"/)
  assert.deepEqual(benchmarkArgs({ ...plan, mode: 'alternatives', paired: true }).slice(-6), [
    '--live',
    '--policy',
    'alternatives',
    '--indices',
    '0',
    '--paired',
  ])
  for (const change of [
    { approved: true },
    { approved: 'calibration' },
    { db: 'local' },
    { id: '../../data' },
    { plan: { ...plan, paired: 1 } },
    { plan: { ...plan, mode: 'run' } },
    { plan: { ...plan, index: 50 } },
    { plan: { ...plan, mode: 'calibrate' } },
    { plan: { ...plan, viewer: '/tmp/test' } },
  ]) {
    await assert.rejects(lab.start({ ...request, ...change }))
  }
  assert.equal(lab.list().runs.length, 0)
})
test('a fixture coding agent goes through the CLI, grade, saved viewer, lesson, restart and recovery', async (t) => {
  const { lab, store, env } = fixture(t)
  await lab.start(request)
  const active = lab.running.done
  await assert.rejects(lab.start({ ...request, id: 'trial-000000000000000000' }))
  await assert.rejects(lab.start({ ...request, plan: { ...plan, paired: true } }))
  await active
  const rec = lab.read(id)
  assert.equal(rec.status, 'complete', rec.note)
  assert.equal(rec.summary.episodes, 1)
  assert.equal((await lab.start(request)).started, rec.started)
  const fresh = new Benchmarks(store, true, env)
  assert.equal(fresh.list().runs.length, 1)
  const result = fresh.result(id)
  const [row] = result.rows
  assert.equal(row.agent, 'realizing-intent')
  assert.ok(row.submissions.length && row.tokens >= 54)
  const lesson = result.lessons[row.id]
  assert.ok(lesson)
  assert.equal(summary(replay(lesson.commands)).improvements, 0)
  assert.match(fresh.result(id, true).html, /window\.VEIL=/)
  assert.match(fresh.result(id, true).html, /fixture-only/)
  assert.deepEqual(store.list(), [])
  const path = join(lab.folder(id), 'status.json')
  const data = JSON.parse(readFileSync(path))
  writeFileSync(path, JSON.stringify({ ...data, status: 'checking', summary: null }))
  assert.equal(fresh.read(id).status, 'interrupted')
  fresh.recover(id)
  await fresh.running.done
  assert.equal(fresh.read(id).status, 'complete')
  assert.deepEqual(fresh.result(id), result)
})

test('a crashed client with no HTTP submission stays partial across a regrade', async (t) => {
  const { lab, env } = fixture(t)
  failedClient(env.HOME)
  await lab.start(request)
  await lab.running.done
  const rec = lab.read(id)
  assert.equal(rec.status, 'partial', rec.note)
  assert.match(rec.note, /no HTTP submission/)
  assert.equal(rec.summary.noSubmission, 1)
  assert.equal(rec.summary.incomplete, 1)
  assert.equal(rec.summary.groups[0].noSubmission, 1)
  assert.deepEqual(lab.result(id).lessons, {})
  assert.equal(lab.result(id).rows[0].exit, 'crash')
  assert.match(lab.result(id, true).html, /window\.VEIL=/)
  const calls = readFileSync(join(env.HOME, 'failure-count'), 'utf8')
  assert.match(calls, /failed/)
  lab.recover(id)
  await lab.running.done
  assert.deepEqual(lab.read(id).summary, rec.summary)
  assert.equal(lab.read(id).status, 'partial')
  assert.equal(readFileSync(join(env.HOME, 'failure-count'), 'utf8'), calls)
})

function slowClient(env, stubborn = false) {
  const client = join(env.HOME, 'bin', 'claude')
  const marker = join(env.HOME, 'started')
  writeFileSync(
    client,
    `#!/usr/bin/env node
if(process.argv.includes('--version')){console.log('fixture only');process.exit(0)}
if(${stubborn})for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>{})
require('fs').appendFileSync(${JSON.stringify(marker)},process.pid+'\\n')
setTimeout(()=>process.exit(0),30000)
`,
    { mode: 0o700 },
  )
  return marker
}
async function watchClient(t, marker) {
  for (let i = 0; i < 400 && !existsSync(marker); i++) await wait(50)
  assert.ok(existsSync(marker), 'provider did not start')
  const pid = Number(readFileSync(marker, 'utf8').trim())
  assert.ok(pid > 1)
  const alive = () => {
    try {
      process.kill(pid, 0)
      return true
    } catch {
      return false
    }
  }
  t.after(() => {
    if (alive())
      try {
        process.kill(pid, 'SIGTERM')
      } catch {}
  })
  return async () => {
    for (let i = 0; alive() && i < 140; i++) await wait(50)
    assert.equal(alive(), false)
    assert.equal(readFileSync(marker, 'utf8').trim(), String(pid))
  }
}
test('operator stop interrupts a running provider before another episode can start', async (t) => {
  const { lab, env } = fixture(t)
  const marker = slowClient(env)
  await lab.start({ ...request, plan: { ...plan, paired: true } })
  const done = lab.running.done
  const stopped = await watchClient(t, marker)
  assert.equal(lab.stop(id).status, 'stopping')
  await done
  await stopped()
  const result = lab.read(id)
  assert.ok(['partial', 'stopped'].includes(result.status), result.status)
  if (result.summary) assert.equal(result.summary.episodes, 1)
})

test('losing the server shuts down its runner and detached client without starting the second arm', async (t) => {
  const { lab, env } = fixture(t)
  const marker = slowClient(env, true)
  const server = spawn(process.execPath, ['cli.mjs', 'serve', '--port', '0', '--dir', env.HOME], {
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const closed = once(server, 'close')
  t.after(async () => {
    server.kill('SIGTERM')
    await closed
  })
  const line = String((await once(server.stdout, 'data', { signal: AbortSignal.timeout(5000) }))[0])
  const origin = line.match(/http:\/\/127.0.0.1:\d+/)[0]
  const html = await (await fetch(origin)).text()
  const session = html.match(/intent-session" content="([a-f0-9]+)"/)[1]
  const res = await fetch(origin + '/api/evaluations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin, 'X-Intent-Session': session },
    body: JSON.stringify({ ...request, plan: { ...plan, paired: true } }),
  })
  assert.equal(res.status, 202, await res.text())
  const stopped = await watchClient(t, marker)
  // A restarted server may see the guard while the old client is still alive.
  assert.equal(lab.read(id).status, 'stopping')
  await assert.rejects(lab.start({ ...request, id: 'trial-000000000000000000' }), /already in progress/)
  assert.throws(() => lab.recover(id), /busy/)
  server.kill('SIGKILL')
  await closed
  await stopped()
  for (let i = 0; i < 140 && lab.read(id).status === 'stopping'; i++) await wait(50)
  assert.equal(lab.read(id).status, 'interrupted')
  assert.equal(lab.busy(), false)
  assert.equal(lab.list().runs.length, 1)
  assert.equal(readFileSync(marker, 'utf8').trim().split('\n').length, 1)
})
