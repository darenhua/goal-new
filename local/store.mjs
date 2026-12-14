/** File adapter. Every successful domain write replaces exactly one JSON file. */
import {
  openSync,
  closeSync,
  readFileSync,
  writeFileSync,
  fsyncSync,
  existsSync,
  mkdirSync,
  renameSync,
  unlinkSync,
  readdirSync,
  statSync,
} from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { exercise } from './practice.mjs'
import { commit, commitSeries, replay, restore } from '../lib/core.mjs'
import { ensure, id, string, root, current, list, checkpoints } from '../lib/records.mjs'

export function atomic(path, record) {
  const staging = path + '.' + randomUUID() + '.tmp'
  const fd = openSync(staging, 'wx', 0o600)
  try {
    try {
      writeFileSync(fd, JSON.stringify(record))
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
    renameSync(staging, path)
    const dir = openSync(dirname(path), 'r')
    try {
      fsyncSync(dir)
    } finally {
      closeSync(dir)
    }
  } finally {
    if (existsSync(staging)) unlinkSync(staging)
  }
}

function exclusive(file, fn) {
  const lock = file + '.lock'
  let fd
  try {
    fd = openSync(lock, 'wx', 0o600)
  } catch (e) {
    if (e.code === 'EEXIST') throw new Error('Another writer holds the project lock')
    throw e
  }
  try {
    writeFileSync(fd, String(process.pid))
    return fn()
  } finally {
    closeSync(fd)
    unlinkSync(lock)
  }
}

export function fromTrace(doc) {
  ensure(doc.format === 'rse-trace/0.8', 'Use a Realizing Intent trace')
  const state = replay(list(doc.commands))
  ensure(state.version > 0, 'An empty trace cannot create a project')
  const marks = checkpoints(state, doc.marks)
  return {
    state,
    marks,
    ...(doc.exercise ? { exercise: exercise(doc.exercise) } : {}),
    name: string(doc.name ?? current(state, root(state)).title),
    description: doc.description || '',
  }
}
// A replacement file may have the same inode as the last cached generation.
function fingerprint(file) {
  const { dev, ino, ctimeNs, mtimeNs, size } = statSync(file, { bigint: true })
  return [dev, ino, ctimeNs, mtimeNs, size].join('/')
}
export class Library {
  constructor(dir, { isRunning } = {}) {
    this.dir = resolve(dir)
    this.isRunning = isRunning
    this.cache = new Map()
    for (const leaf of ['projects', 'runs']) mkdirSync(join(this.dir, leaf), { recursive: true, mode: 0o700 })
  }
  file(name) {
    return join(this.dir, 'projects', id(name) + '.json')
  }
  create({ name, trace, projectId }) {
    const uid = id(projectId ?? 'p-' + randomUUID())
    const file = this.file(uid)
    return exclusive(file, () => {
      ensure(!existsSync(file), 'That project already exists')
      const doc = fromTrace(trace)
      if (name) doc.name = string(name)
      const record = { ...doc, id: uid, updated: new Date().toISOString() }
      atomic(file, record)
      this.cache.set(uid, { record, stamp: fingerprint(file) })
      return record
    })
  }
  load(name) {
    const file = this.file(name)
    ensure(existsSync(file), 'Project does not exist')
    const stamp = fingerprint(file)
    const cached = this.cache.get(name)
    if (cached?.stamp === stamp) return cached.record
    const record = JSON.parse(readFileSync(file, 'utf8'))
    ensure(record.id === name, 'Wrong project file')
    record.state = restore(record.state)
    this.cache.set(name, { record, stamp })
    return record
  }
  list() {
    return readdirSync(join(this.dir, 'projects'))
      .filter((k) => k.endsWith('.json'))
      .map((k) => {
        const name = k.slice(0, -5)
        try {
          const record = this.load(name)
          return { id: record.id, name: record.name, version: record.state.version, updated: record.updated }
        } catch {
          return { id: name, name: 'Unreadable project · ' + name, unavailable: true, updated: '' }
        }
      })
      .sort((a, b) => b.updated.localeCompare(a.updated))
  }
  apply(name, { commands, command, expectedVersion, commandId }) {
    const file = this.file(name)
    return exclusive(file, () => {
      const prev = this.load(name)
      const result = commands
        ? commitSeries(prev.state, commands, expectedVersion)
        : commit(prev.state, command, expectedVersion, commandId)
      if (result.replayed) return { project: prev, receipt: result.receipt, replayed: true }
      const project = { ...prev, state: result.state, updated: new Date().toISOString() }
      atomic(file, project)
      this.cache.set(name, { record: project, stamp: fingerprint(file) })
      return { project, receipt: result.receipt, receipts: result.receipts, replayed: false }
    })
  }
  saveRun(project, job) {
    const dir = join(this.dir, 'runs', id(project))
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    atomic(join(dir, id(job.id) + '.json'), job)
  }
  runs(project) {
    const dir = join(this.dir, 'runs', id(project))
    if (!existsSync(dir)) return []
    return readdirSync(dir)
      .filter((x) => x.endsWith('.json'))
      .map((name) => this.job(project, name.slice(0, -5)))
      .sort((a, b) => b.started - a.started)
  }
  job(project, run) {
    const file = join(this.dir, 'runs', id(project), id(run) + '.json')
    ensure(existsSync(file), 'Unknown run')
    const job = JSON.parse(readFileSync(file, 'utf8'))
    // Normalize in one place so a restart cannot leave a phantom assignment
    // occupying a slot in admission but absent in the queue or continuation UI.
    if (this.isRunning && !job.ended && !this.isRunning(project, job.id)) {
      job.status = 'interrupted'
      job.ended = job.events.at(-1)?.at ?? job.started
      if (job.events.length) job.usage.incomplete = true
      job.error =
        'The server stopped before this assignment finished. Inspect any returned files before starting again.'
      this.saveRun(project, job)
    }
    return job
  }
}
