/** A single explicit run per private directory. The browser cannot choose a
 * database path, client command, target, seed or grading implementation. */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ensure, equal, fields, oneOf } from '../lib/records.mjs'
import { subprocess } from '../agents/provider.mjs'
import { atomic } from './store.mjs'
import { available } from './practice.mjs'

const script = (file) => fileURLToPath(new URL('../eval/' + file, import.meta.url))
const pattern = /^trial-[0-9a-f]{18}$/
const activeStates = new Set(['running', 'stopping', 'checking'])

// After a restart, wait for a guard to reap its own clients. Never send
// signals using persisted PIDs, which can have been reused.
function guardActive(pid, cwd) {
  if (!Number.isSafeInteger(pid) || pid <= 1) return false
  try {
    return (
      realpathSync('/proc/' + pid + '/cwd') === realpathSync(cwd) &&
      readFileSync('/proc/' + pid + '/cmdline', 'utf8')
        .split('\0')
        .includes(script('guard.py'))
    )
  } catch {
    return false
  }
}

function partialNote(summary, rec) {
  const notes = []
  if (rec.stopped) notes.push('Stopped before the run finished.')
  if (summary.episodes !== summary.expected)
    notes.push(summary.episodes + ' of ' + summary.expected + ' planned episodes were saved.')
  if (summary.noSubmission)
    notes.push(
      summary.noSubmission === 1
        ? 'One episode had no HTTP submission.'
        : summary.noSubmission + ' episodes had no HTTP submission.',
    )
  if (summary.incomplete) notes.push('Provider usage may be incomplete.')
  if (!notes.length) notes.push('The runner exited early.')
  return notes.join(' ') + ' Only confirmed submissions count as wins.'
}

export function benchmarkArgs(plan) {
  fields(plan, ['mode', 'index', 'paired'], 'Evaluation')
  oneOf(plan.mode, ['calibrate', 'team', 'alternatives'], 'evaluation mode')
  ensure(
    typeof plan.paired === 'boolean' && Number.isInteger(plan.index) && plan.index >= 0 && plan.index < 50,
    'Select one of the 50 services',
  )
  const args = ['-B', script('guard.py'), '--db', 'episodes.sqlite3']
  if (plan.mode === 'calibrate') {
    ensure(plan.index === 0 && !plan.paired, 'Calibration covers one fixed task with no live arms')
    return [...args, '--calibrate']
  }
  return [
    ...args,
    '--live',
    '--policy',
    plan.mode,
    '--indices',
    String(plan.index),
    ...(plan.paired ? ['--paired'] : []),
  ]
}

export class Benchmarks {
  constructor(store, agents, env = process.env) {
    this.dir = join(store.dir, 'evaluations')
    this.enabled = agents && available && process.platform === 'linux'
    this.env = env
    this.running = null
  }
  folder(id) {
    ensure(typeof id === 'string' && pattern.test(id), 'Invalid evaluation ID')
    return join(this.dir, id)
  }
  write(rec) {
    atomic(join(this.folder(rec.id), 'status.json'), rec)
    return rec
  }
  read(id) {
    const path = join(this.folder(id), 'status.json')
    ensure(existsSync(path), 'Unknown evaluation')
    const rec = JSON.parse(readFileSync(path, 'utf8'))
    ensure(rec.id === id, 'Evaluation identity mismatch')
    if (activeStates.has(rec.status) && this.running?.id !== id) {
      if (guardActive(rec.guard, this.folder(id))) {
        return { ...rec, status: 'stopping', note: 'Waiting for the previous runner to shut down.' }
      }
      delete rec.guard
      rec.status = 'interrupted'
      rec.note = 'The server stopped before the result was saved. No calls will restart automatically.'
      rec.ended = Date.now()
      this.write(rec)
    }
    return rec
  }
  list() {
    const entries = existsSync(this.dir) ? readdirSync(this.dir) : []
    const rows = entries
      .filter((id) => pattern.test(id) && existsSync(join(this.folder(id), 'status.json')))
      .map((id) => this.read(id))
    return { enabled: this.enabled, runs: rows.sort((a, b) => b.started - a.started) }
  }
  busy() {
    return !!this.running || this.list().runs.some((r) => activeStates.has(r.status))
  }
  async catalog() {
    ensure(this.enabled, 'Start an agent-enabled server with the sibling veil grader')
    if (this.tasks) return this.tasks
    const reply = await subprocess('python3', ['-B', script('local_lab.py'), 'catalog'], '', {
      timeout: 8000,
      env: this.env,
    })
    ensure(!reply.code, 'The local task catalog is unavailable. Verify the matching Python grader.')
    this.tasks = JSON.parse(reply.stdout)
    return this.tasks
  }
  async start(body) {
    fields(body, ['id', 'plan', 'approved'], 'Evaluation request')
    const { id, plan } = body
    const args = benchmarkArgs(plan)
    ensure(this.enabled, 'Local evaluation dispatch is disabled')
    ensure(
      body.approved === (plan.mode === 'calibrate' ? 'calibration' : 'provider'),
      'Approve this evaluation mode explicitly',
    )
    const cwd = this.folder(id)
    const task = (await this.catalog())[plan.index]
    ensure(task?.index === plan.index, 'Unrecognized service')
    if (existsSync(cwd)) {
      const earlier = this.read(id)
      ensure(equal(earlier.plan, plan), 'That run ID belongs to a different evaluation')
      return earlier
    }
    ensure(!this.busy(), 'A local evaluation is already in progress')
    mkdirSync(this.dir, { recursive: true, mode: 0o700 })
    mkdirSync(cwd, { mode: 0o700 })
    const rec = this.write({
      id,
      plan,
      resource: task.resource,
      status: 'running',
      started: Date.now(),
      note: 'Preparing isolated HTTP checks',
    })
    this.launch(rec, args)
    return rec
  }
  launch(rec, args) {
    const state = (this.running = { id: rec.id, rec })
    state.done = this.execute(state, args)
      .catch(() => {
        rec.status = 'failed'
        rec.ended = Date.now()
        rec.note = 'Could not save the evaluation. Check the local data directory.'
        try {
          this.write(rec)
        } catch {}
      })
      .finally(() => {
        if (this.running === state) this.running = null
      })
  }
  async execute(state, args) {
    const rec = state.rec,
      cwd = this.folder(rec.id)
    if (args) {
      rec.exitCode = await new Promise((resolve) => {
        const child = (state.child = spawn('python3', args, {
          cwd,
          env: this.env,
          // EOF on this private pipe also stops the guard on a server crash.
          stdio: ['pipe', 'pipe', 'ignore'],
          detached: true,
        }))
        child.stdin.on('error', () => {})
        const max = rec.plan.mode === 'calibrate' ? 120000 : rec.plan.paired ? 250000 : 150000
        const timer = setTimeout(() => this.stop(rec.id, true), max)
        child.stdout.on('data', (buf) => {
          if (state.stopped) return
          if (buf.toString().startsWith('Batch ')) {
            rec.note = rec.plan.paired ? 'Running two matched episodes' : 'Running one bounded coding episode'
            this.write(rec)
          }
        })
        child.on('error', () => {})
        child.once('close', (exit) => {
          state.child = null
          clearTimeout(timer)
          resolve(exit ?? 1)
        })
        rec.guard = child.pid
        this.write(rec)
      })
      delete rec.guard
    }
    rec.status = 'checking'
    rec.note = 'Regrading committed submissions and saving the viewer'
    this.write(rec)
    let summary = null
    if (existsSync(join(cwd, 'episodes.sqlite3'))) {
      try {
        const out = await subprocess('python3', ['-B', script('local_lab.py'), 'collect'], '', {
          cwd,
          timeout: 120000,
          env: this.env,
        })
        if (!out.code) summary = JSON.parse(out.stdout)
      } catch {}
    }
    rec.summary = summary
    rec.ended = Date.now()
    if (
      summary &&
      summary.episodes === summary.expected &&
      !rec.exitCode &&
      !rec.stopped &&
      !summary.noSubmission &&
      !summary.incomplete
    ) {
      rec.status = 'complete'
      rec.note = 'All recorded episodes were independently regraded.'
    } else if (summary) {
      rec.status = 'partial'
      rec.note = partialNote(summary, rec)
    } else {
      rec.status = rec.stopped ? 'stopped' : 'failed'
      rec.note = rec.stopped
        ? 'Stopped before a verified episode was available. Provider work may still be billed.'
        : rec.exitCode === 75
          ? 'A previous runner is still shutting down. No episode started.'
          : rec.exitCode === 78
            ? 'This server requires Linux with process supervision. No episode started.'
            : 'No verified batch is available. Check Python, Bubblewrap, the matching veil checkout and the selected client. Missing or invalid episodes have no score.'
    }
    this.write(rec)
  }
  stop(id, timeout = false) {
    const state = this.running
    ensure(state?.id === id && state.child, 'No active episode for this run')
    if (!state.stopped) {
      state.stopped = true
      state.rec.stopped = true
      state.rec.status = 'stopping'
      state.rec.note = timeout ? 'Time limit reached' : 'Stopping the current episode'
      state.child.stdin.end()
      state.child.kill('SIGINT')
      this.write(state.rec)
    }
    return state.rec
  }
  recover(id) {
    ensure(this.enabled && !this.busy(), 'The local runner is busy or disabled')
    const rec = this.read(id)
    ensure(
      ['partial', 'failed', 'stopped', 'interrupted'].includes(rec.status),
      'Only incomplete runs can be recovered',
    )
    ensure(existsSync(join(this.folder(id), 'episodes.sqlite3')), 'No episode database exists')
    delete rec.ended
    delete rec.summary
    this.launch(rec, null)
    return rec
  }
  result(id, viewer = false) {
    const rec = this.read(id)
    ensure(rec.summary && ['complete', 'partial'].includes(rec.status), 'No verified result yet')
    const dir = this.folder(id)
    if (viewer) return { html: readFileSync(join(dir, 'viewer.html'), 'utf8') }
    const details = JSON.parse(readFileSync(join(dir, 'details.json'), 'utf8'))
    ensure(details.batch === rec.summary.batch, 'Saved result does not match the run')
    return details
  }
  shutdown() {
    if (this.running?.child) this.stop(this.running.id)
    return this.running?.done
  }
}
