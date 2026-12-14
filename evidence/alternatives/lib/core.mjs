/** The only scientific write path, used from Node and the browser. */
import {
  Invalid,
  rules,
  staged,
  at,
  canonical,
  delta,
  empty,
  ensure,
  equal,
  exact,
  fields,
  get,
  id,
  key,
  list,
  obj,
  oneOf,
  ref,
  same,
  string,
  unique,
} from './records.mjs'
import { addIdea, createProblem, revise, validateGraph } from './graph.mjs'
import { openBet, recordOutcome, review, settleBet, returnResult } from './bets.mjs'
import { validity } from './validity.mjs'

export { empty, at }
const operations = {
  init: createProblem,
  addIdea,
  decompose: createProblem,
  revise,
  openBet,
  recordOutcome,
  review,
  settleBet,
  returnResult,
}

// Receipts also keep the complete canonical command. Equality always compares it,
// so a collision in the short display fingerprint cannot cause a false retry.
export function digest(command) {
  let h = 14695981039346656037n
  for (const ch of new TextEncoder().encode(canonical(command)))
    h = BigInt.asUintN(64, (h ^ BigInt(ch)) * 1099511628211n)
  return 'fnv64:' + h.toString(16).padStart(16, '0')
}

function transaction(prev, basis) {
  const s = { ...prev }
  for (const table of ['bindings', 'current', 'selection', 'essential', 'records', 'heads', 'settlements'])
    s[table] = { ...s[table] }
  const created = []
  s[staged] = created
  function unused(k) {
    id(k)
    ensure(
      !s.records[k] && !s.bindings[k] && !Object.values(s.bindings).some((p) => p.output === k),
      'Identifier already in use',
      [k],
    )
  }
  function write(type, name, data) {
    id(name)
    const records = s.records[name] || []
    const owner = Object.values(s.bindings).find((p) => p.output === name)
    if (owner)
      ensure(
        type === 'artifact' && data.role === 'output' && data.owner === owner.id,
        'Reserved output identifier',
      )
    if (s.bindings[name]) ensure(type === 'formulation', 'Reserved Problem identifier')
    ensure(!records.length || records[0].type === type, 'Identifier belongs to another record type')
    const r = { id: name, rev: records.length + 1 }
    ensure(!['type', 'rev', 'id'].some((k) => k in data), 'Cannot supply identity metadata')
    s.records[name] = [...records, { type, ...r, ...data }]
    created.push(r)
    return r
  }
  const append = (type, k, data) => {
    unused(k)
    return write(type, k, data)
  }
  const publish = (type, k, data) => (s.current[k] = write(type, k, data))
  const checkFields = (c, names) => fields(c, ['op', 'basis', 'reason', ...names], c.op)
  return { s, created, unused, write, append, publish, basis, fields: checkFields }
}

function changed(before, after, changes, created) {
  const ids = new Set([
    ...changes.map((x) => x.key.id ?? x.key.problem ?? x.key.bet),
    ...created.map((r) => r.id),
  ])
  const old = validity(before),
    next = validity(after)
  for (const [p, r] of Object.entries(after.heads)) {
    if (!r) continue
    if (!same(before.heads[p], r) || old.evaluate(r).ok !== next.evaluate(r).ok) {
      ids.add(p)
      ids.add(r.id)
    }
  }
  return [...ids]
}

function transition(state, raw, expectedVersion, commandId) {
  id(commandId, 'Command ID')
  // No caller-supplied deltas, clocks or generated IDs. Data copied once at ingress.
  const command = JSON.parse(canonical(obj(raw, 'Command')))
  const previous = state.receipts.find((x) => x.commandId === commandId)
  if (previous) {
    ensure(equal(previous.command, command), 'Command ID already used for a different operation')
    return {
      state,
      created: previous.created,
      affected: previous.affected,
      receipt: previous,
      replayed: true,
    }
  }
  ensure(expectedVersion === state.version, 'This project changed. Reload before editing.', [
    String(expectedVersion),
    String(state.version),
  ])
  oneOf(command.op, Object.keys(operations), 'operation')
  ensure(state.version || command.op === 'init', 'Initialize the root first')
  if ('reason' in command) string(command.reason, 'Reason')
  const basis = unique(
    list(command.basis ?? []).map((r) => {
      get(state, r)
      return exact(r)
    }),
    key,
    'causal source',
  )
  const tx = transaction(state, basis)
  operations[command.op](tx, command)
  const { s, created } = tx
  validateGraph(s)
  const changes = delta(state, s)
  ensure(created.length || changes.length, 'This command has no effect')
  const affected = changed(state, s, changes, created)
  const receipt = {
    version: ++s.version,
    commandId,
    digest: digest(command),
    operation: command.op,
    basis,
    created,
    changes,
    affected,
    command,
  }
  if (command.reason) receipt.reason = command.reason
  else if (command.op === 'init') receipt.reason = 'Initial selection'
  delete s[staged]
  s.receipts = [...state.receipts, receipt]
  return { state: s, created, affected, receipt, replayed: false }
}

export function apply(state, command, expectedVersion, commandId) {
  try {
    return transition(state, command, expectedVersion, commandId)
  } catch (e) {
    if (e instanceof Invalid) return { error: e.message, details: e.details }
    throw e
  }
}
export function commit(state, command, expectedVersion, commandId) {
  const result = apply(state, command, expectedVersion, commandId)
  if (result.error) throw new Invalid(result.error, result.details)
  return result
}
export function can(s, c, version = s.version, commandId = 'preview-' + (version + 1)) {
  while (s.receipts.some((r) => r.commandId === commandId)) commandId += 'x'
  const result = apply(s, c, version, commandId)
  if (result.error) return { ok: false, ...result }
  return { ok: true, created: result.created, affected: result.affected, changes: result.receipt.changes }
}
export function replay(commands) {
  let s = empty()
  for (const row of list(commands)) {
    fields(row, ['command', 'commandId'], 'Trace entry')
    const result = commit(s, row.command, s.version, row.commandId)
    ensure(!result.replayed, 'A saved trace cannot repeat a command')
    s = result.state
  }
  return s
}
export const trace = (s) => s.receipts.map(({ command, commandId }) => ({ command, commandId }))

export function restore(x) {
  obj(x, 'Project')
  ensure(x.format === 'rse/0.8', 'Unknown project format')
  ensure(
    !x.rules || x.rules === rules,
    'This store needs a different reducer version. Open its original application to export the trace.',
  )
  // Validate every command on import. Derived impact sets are not evidence.
  const restored = replay(trace(x))
  const comparable = {
    ...x,
    rules,
    receipts: x.receipts.map((r, i) => ({ ...r, affected: restored.receipts[i]?.affected })),
  }
  ensure(equal(comparable, restored), 'Stored projections or records disagree with the command history')
  return restored
}

/** A single local save may contain a reviewed sequence of ordinary commands.
 * All receipts are preserved. A failed prefix is never exposed to the adapter. */
export function commitSeries(state, commands, expectedVersion) {
  const rows = unique(list(commands, 'Commands'), (row) => row?.commandId, 'command ID')
  ensure(rows.length > 0 && rows.length <= 80, 'Save one to eighty commands at a time')
  const receipts = []
  let pending = state
  for (const [i, row] of rows.entries()) {
    fields(row, ['commandId', 'command'], 'Sequence entry')
    const result = commit(pending, row.command, expectedVersion + i, row.commandId)
    ensure(
      result.receipt.version === expectedVersion + i + 1,
      'This sequence does not match the recorded versions',
    )
    pending = result.state
    receipts.push(result.receipt)
  }
  const replayed = pending === state
  ensure(replayed || state.version === expectedVersion, 'This project changed. Reload before editing.')
  return { state: pending, receipts, receipt: receipts.at(-1), replayed }
}
