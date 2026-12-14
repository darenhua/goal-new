/** Immutable scientific records and the journal's small, replayable projection. */
export class Invalid extends Error {
  constructor(message, details = []) {
    super(message)
    this.name = 'Invalid'
    this.details = details
  }
}
export function ensure(ok, msg, details) {
  if (!ok) throw new Invalid(msg, details)
}
export function obj(x, label = 'Object') {
  ensure(
    x && typeof x === 'object' && !Array.isArray(x) && Object.getPrototypeOf(x) === Object.prototype,
    label + ' must be an object',
  )
  return x
}
export function fields(x, names, label = 'Record') {
  obj(x, label)
  const unknown = Object.keys(x).filter((k) => !names.includes(k))
  ensure(!unknown.length, label + ' has unexpected fields', unknown)
  return x
}
export function string(x, label = 'Text') {
  ensure(typeof x === 'string' && x.trim(), label + ' is required')
  return x
}
export function id(x, label = 'Identifier') {
  ensure(
    typeof x === 'string' && /^[A-Za-z0-9][A-Za-z0-9:._-]{0,127}$/.test(x) && !(x in Object.prototype),
    label + ' must be a safe identifier',
    [String(x)],
  )
  return x
}
export function oneOf(x, allowed, label) {
  ensure(allowed.includes(x), 'Choose a valid ' + label, allowed)
  return x
}
export function list(x, label = 'List') {
  ensure(Array.isArray(x), label + ' must be a list')
  return x
}
export function unique(xs, key = (x) => x, label = 'item') {
  const keys = list(xs).map(key)
  ensure(keys.length === new Set(keys).size, 'Duplicate ' + label)
  return xs
}
export function ids(xs) {
  return unique(
    list(xs).map((x) => id(x)),
    (x) => x,
    'identifier',
  )
}
export function ref(x) {
  return { id: x.id, rev: x.rev }
}
export function exact(x) {
  fields(x, ['id', 'rev'], 'Exact reference')
  id(x.id)
  ensure(Number.isSafeInteger(x.rev) && x.rev >= 1, 'Expected a positive revision')
  return ref(x)
}
export function key(r) {
  return r ? r.id + '@' + r.rev : '∅'
}
export function same(a, b) {
  return a == null || b == null ? a === b : a.id === b.id && a.rev === b.rev
}
export function parse(value) {
  const [name, rev, ...extra] = string(value, 'Reference').split('@')
  ensure(!extra.length && /^[1-9][0-9]*$/.test(rev), 'Use an exact id@revision reference')
  return exact({ id: name, rev: Number(rev) })
}
export function canonical(x) {
  if (Array.isArray(x)) return '[' + x.map(canonical).join(',') + ']'
  if (x !== null && typeof x === 'object') {
    return (
      '{' +
      Object.keys(obj(x))
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canonical(x[k]))
        .join(',') +
      '}'
    )
  }
  ensure(
    x === null || typeof x === 'string' || typeof x === 'boolean' || Number.isFinite(x),
    'Expected JSON data',
  )
  return JSON.stringify(x)
}
export function equal(a, b) {
  return canonical(a) === canonical(b)
}
export const rules = 'rse/0.8.1'
export const staged = Symbol('created in transaction')
export const empty = () => ({
  format: 'rse/0.8',
  rules,
  version: 0,
  records: {},
  bindings: {},
  current: {},
  selection: {},
  heads: {},
  essential: {},
  settlements: {},
  receipts: [],
})
export function root(s) {
  return Object.keys(s.bindings).find((k) => !s.bindings[k].parent)
}
export function get(s, r, type) {
  const { id: name, rev } = exact(r),
    record = s.records[name]?.[rev - 1]
  ensure(record, 'No record for ' + key(r))
  ensure(!type || record.type === type, key(r) + ' must refer to ' + type)
  return record
}
export function once(s, name, type) {
  return get(s, { id: name, rev: 1 }, type)
}
export function current(s, name, type) {
  const r = s.current[id(name)]
  ensure(r, 'Missing current ' + (type || 'record') + ' ' + name)
  return get(s, r, type)
}
export function binding(s, name, active = false) {
  const p = s.bindings[id(name, 'Problem')]
  ensure(p, 'Unknown Problem ' + name)
  if (active) ensure(p.retention !== 'archived', 'This Problem is archived')
  return p
}
export function all(s, type) {
  // JavaScript object iteration sorts integer keys. Commit order is authoritative.
  const records = []
  function include(r) {
    const v = s.records[r.id][r.rev - 1]
    if (!type || v.type === type) records.push(v)
  }
  for (const receipt of s.receipts) for (const r of receipt.created) include(r)
  for (const r of s[staged] ?? []) include(r)
  return records
}
export function selection(s, p) {
  return get(s, s.selection[id(p)], 'idea')
}
export function outcome(s, bet) {
  return all(s, 'outcome').find((o) => o.bet === bet)
}
export function settled(s, bet) {
  return s.settlements[bet] ? get(s, s.settlements[bet], 'settlement') : null
}
export function content(x) {
  fields(x, ['text', 'snapshot', 'uri'], 'Content')
  for (const k of Object.keys(x)) string(x[k], k)
  ensure(
    x.text || (x.snapshot && !/^(https?:|file:|\/)/i.test(x.snapshot)),
    'Copy the text or record an immutable snapshot. A link alone cannot establish evidence.',
  )
  return x
}
export function counts(x) {
  fields(x, ['work', 'reviews'], 'Counts')
  if ('work' in x) ensure(Number.isFinite(x.work) && x.work >= 0, 'Expected nonnegative work')
  if ('reviews' in x)
    ensure(Number.isSafeInteger(x.reviews) && x.reviews >= 0, 'Expected a nonnegative whole review count')
  return x
}
export function route(s, owner, r) {
  fields(r, ['kind', 'anchor'], 'Return route')
  oneOf(r.kind, ['design', 'work'], 'destination')
  const a = current(s, r.anchor, 'anchor')
  ensure(
    a.owner === owner && a.kind === (r.kind === 'design' ? 'design' : 'step'),
    'Return to a design or step of the owning parent',
  )
  return r
}
export function needs(s, xs) {
  return unique(
    list(xs).map((n) => {
      fields(n, ['ref', 'head'], 'Need')
      const v = get(s, n.ref)
      oneOf(n.head, ['current', 'accepted'], 'need')
      ensure(
        n.head === 'accepted'
          ? v.role === 'output'
          : ['anchor', 'formulation', 'idea'].includes(v.type) || ['spec', 'dag'].includes(v.role),
        'Wrong need kind for ' + key(n.ref),
      )
      return n
    }),
    (n) => n.ref.id,
    'need for one identity',
  )
}
export function acyclic(graph, label) {
  // Topological elimination over logical identities, independent of tree depth.
  const incoming = new Map(),
    children = new Map()
  for (const [from, dependencies] of graph) {
    incoming.set(from, dependencies.length)
    for (const d of dependencies) {
      if (!children.has(d)) children.set(d, [])
      children.get(d).push(from)
      if (!incoming.has(d)) incoming.set(d, 0)
    }
  }
  const queue = [...incoming.keys()].filter((k) => !incoming.get(k))
  for (let i = 0; i < queue.length; i++)
    for (const d of children.get(queue[i]) || []) {
      incoming.set(d, incoming.get(d) - 1)
      if (!incoming.get(d)) queue.push(d)
    }
  ensure(
    queue.length === incoming.size,
    label + ' must be acyclic',
    [...incoming].filter(([, n]) => n > 0).map(([k]) => k),
  )
}
const tables = {
  'problem-binding': 'bindings',
  current: 'current',
  selection: 'selection',
  'committed-output': 'heads',
  essential: 'essential',
  settlement: 'settlements',
}
function projectionKey(kind, k) {
  return {
    kind,
    [kind === 'settlement'
      ? 'bet'
      : ['selection', 'committed-output', 'essential'].includes(kind)
        ? 'problem'
        : 'id']: k,
  }
}
export function delta(prev, next) {
  const changes = []
  for (const [kind, table] of Object.entries(tables)) {
    for (const k of new Set([...Object.keys(prev[table]), ...Object.keys(next[table])])) {
      const before = prev[table][k] ?? (kind === 'essential' ? false : null)
      const after = next[table][k] ?? (kind === 'essential' ? false : null)
      if (before !== after && !equal(before, after))
        changes.push({ key: projectionKey(kind, k), before, after })
    }
  }
  return changes
}
export function at(s, t = s.version) {
  ensure(Number.isInteger(t) && t >= 0 && t <= s.version, 'Unknown state version')
  if (t === s.version) return s
  const snap = empty()
  for (const receipt of s.receipts.slice(0, t)) {
    for (const r of receipt.created) (snap.records[r.id] ??= []).push(get(s, r))
    for (const change of receipt.changes) {
      const k = change.key,
        name = k.id ?? k.bet ?? k.problem,
        table = tables[k.kind]
      if (change.after === null) delete snap[table][name]
      else snap[table][name] = change.after
      if (k.kind === 'problem-binding' && !change.before) {
        snap.heads[name] ??= null
        snap.essential[name] ??= false
      }
    }
    snap.receipts.push(receipt)
    snap.version = receipt.version
  }
  return snap
}

/** A replay step must have a unique position and a target that existed then. */
export function checkpoints(s, rows = []) {
  const created = new Map()
  for (const receipt of s.receipts)
    for (const r of receipt.created) if (r.rev === 1) created.set(r.id, receipt.version)
  let last = 0
  return list(rows).map((row) => {
    const { version, title, note, problem = root(s), bet = null } = obj(row, 'Checkpoint')
    ensure(
      Number.isSafeInteger(version) && version > last && version <= s.version,
      'Checkpoints must be in strictly increasing order within the project',
    )
    last = version
    ensure(s.bindings[id(problem)] && created.get(problem) <= version, 'Unknown checkpoint Problem')
    if (bet !== null)
      ensure(
        created.get(id(bet)) <= version && once(s, bet, 'bet').problem.id === problem,
        'Unknown checkpoint Bet',
      )
    return { version, title: string(title), note: string(note), problem, bet }
  })
}
