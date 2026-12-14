import { replay, commit, commitSeries, trace } from '../lib/core.mjs'
import { ensure, id, string, checkpoints } from '../lib/records.mjs'
import { uid } from './common.mjs'
const token = document.querySelector('meta[name=intent-session]').content
export const portable = Boolean(window.INTENT_DATA)
const prefix = 'realizing-intent.v08.project.'
let memoryOnly = false
const ram = new Map()
try {
  localStorage.getItem(prefix)
} catch {
  memoryOnly = true
}
export function memory() {
  return memoryOnly
}
export async function data(name) {
  if (portable) return window.INTENT_DATA[name]
  const r = await fetch('/' + name + '.json')
  ensure(r.ok, 'Cannot load ' + name)
  return r.json()
}
export async function request(path, body = null) {
  ensure(!portable, 'Open the local server for connected coding agents')
  const r = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'X-Intent-Session': token, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const result = await r.json()
  if (!r.ok) throw new Error([result.error, ...(result.details ?? [])].join(' · '))
  return result
}
export const projectTrace = (doc, version = doc.state.version) => ({
  format: 'rse-trace/0.8',
  name: doc.name,
  description: doc.description,
  ...(doc.exercise ? { exercise: doc.exercise } : {}),
  marks: doc.marks.filter((m) => m.version <= version),
  commands: trace(doc.state).slice(0, version),
})
function put(doc) {
  const snapshot = JSON.stringify({
    id: doc.id,
    updated: doc.updated,
    demo: doc.demo,
    trace: projectTrace(doc),
  })
  if (memoryOnly) ram.set(prefix + doc.id, snapshot)
  else localStorage.setItem(prefix + doc.id, snapshot)
  return doc
}
function parse(raw) {
  ensure(raw?.trace?.format === 'rse-trace/0.8', 'Choose a valid project export')
  const s = replay(raw.trace.commands)
  ensure(s.version, 'A project needs a root')
  const marks = checkpoints(s, raw.trace.marks)
  return {
    id: id(raw.id),
    demo: raw.demo,
    ...(raw.trace.exercise ? { exercise: raw.trace.exercise } : {}),
    name: string(raw.trace.name),
    description: raw.trace.description ?? '',
    updated: raw.updated,
    state: s,
    marks,
  }
}
function raw(pid) {
  const k = prefix + id(pid)
  return JSON.parse(memoryOnly ? ram.get(k) : localStorage.getItem(k))
}
export async function listProjects() {
  if (!portable) return request('projects')
  const projects = (memoryOnly ? [...ram.keys()] : Object.keys(localStorage))
    .filter((k) => k.startsWith(prefix))
    .flatMap((k) => {
      try {
        const r = raw(k.slice(prefix.length))
        return [{ id: r.id, name: r.trace.name, updated: r.updated, version: r.trace.commands.length }]
      } catch {
        return []
      }
    })
    .sort((a, b) => b.updated.localeCompare(a.updated))
  return { projects, agents: false }
}
export async function create(doc, demo = null) {
  if (portable) return put(parse({ id: uid('p'), demo, updated: new Date().toISOString(), trace: doc }))
  return request('projects', demo ? { demo } : { trace: doc })
}
export async function readRuns(doc) {
  if (portable) return doc.demo ? ((await data('evidence/runs/' + doc.demo)) ?? []) : []
  return request('projects/' + doc.id + '/runs')
}
export async function load(pid) {
  if (!portable) return request('projects/' + id(pid))
  return parse(raw(pid))
}
export async function mutate(doc, c, commandId) {
  const envelope = { command: c, commandId, expectedVersion: doc.state.version }
  return applyEnvelope(doc, envelope)
}
export async function mutateSeries(doc, commands) {
  return applyEnvelope(doc, { commands, expectedVersion: doc.state.version })
}
async function applyEnvelope(doc, envelope) {
  if (!portable) return (await request('projects/' + doc.id + '/apply', envelope)).project
  function write() {
    const fresh = parse(raw(doc.id))
    const result = envelope.commands
      ? commitSeries(fresh.state, envelope.commands, envelope.expectedVersion)
      : commit(fresh.state, envelope.command, envelope.expectedVersion, envelope.commandId)
    return put({ ...fresh, state: result.state, updated: new Date().toISOString() })
  }
  if (navigator.locks) return navigator.locks.request(prefix + doc.id, write)
  return write()
}
