import {
  acyclic,
  binding,
  content,
  current,
  ensure,
  equal,
  exact,
  fields,
  get,
  id,
  ids,
  key,
  list,
  needs,
  obj,
  oneOf,
  ref,
  route,
  same,
  selection,
  string,
  unique,
  root,
} from './records.mjs'
import { validateDependencies } from './validity.mjs'

export function validateGraph(s) {
  const roots = Object.values(s.bindings).filter((p) => !p.parent)
  ensure(roots.length === 1 && s.essential[root(s)], 'One essential root is required')
  const tree = new Map()
  for (const p of Object.values(s.bindings)) {
    const f = current(s, p.id, 'formulation')
    const h = selection(s, p.id)
    ensure(h.problem === p.id && same(h, s.current[h.id]), 'Selection must be this Problem’s current Idea')
    tree.set(p.id, p.parent ? [p.parent] : [])
    if (p.parent) {
      const parent = binding(s, p.parent)
      if (p.retention !== 'archived') {
        ensure(parent.retention !== 'archived', 'Archive active children first')
        route(s, p.parent, p.returnTo)
      }
      if (s.essential[p.id]) {
        ensure(
          s.essential[p.parent] && p.retention === 'retained' && selection(s, p.parent).parts.includes(p.id),
          'An essential child must be a retained required part under an essential parent. Demote it first.',
          [p.id],
        )
      }
    } else ensure(p.retention === 'retained', 'The root must remain retained')
    for (const k of f.criteria) {
      const a = current(s, k, 'anchor')
      ensure(a.kind === 'criterion' && a.owner === p.id, 'Criteria must belong to their Problem')
    }
    ensure(f.criteria.length, 'At least one criterion is required')
    checkMembers(s, h, p.retention !== 'archived')
    for (const role of ['spec', 'dag'])
      if (p[role]) {
        const control = current(s, p[role], 'artifact')
        ensure(control.role === role && control.owner === p.id, 'Invalid control owner')
        const steps = new Map()
        for (const r of control.anchors) {
          const a = get(s, r, 'anchor')
          ensure(
            same(s.current[r.id], r) && a.artifact === p[role] && a.owner === p.id,
            'Invalid control anchor ' + key(r),
          )
          if (role === 'dag') steps.set(a.id, a.after)
        }
        for (const after of steps.values())
          for (const k of after) ensure(steps.has(k), 'A predecessor must be a step of the same DAG', [k])
        acyclic(steps, 'Plan steps')
      }
  }
  acyclic(tree, 'Ownership')
  validateDependencies(s)
}

function checkMembers(s, h, active = true) {
  unique([...h.parts, ...h.investigations], (x) => x, 'member across parts and investigations')
  for (const child of [...h.parts, ...h.investigations])
    ensure(binding(s, child, active).parent === h.problem, 'The child must belong to this Problem')
}

function ideaData(s, problem, x) {
  const h = {
    problem,
    hypothesis: string(x.hypothesis, 'Idea hypothesis'),
    parts: ids(x.parts ?? []),
    investigations: ids(x.investigations ?? []),
  }
  checkMembers(s, h)
  return h
}

function anchor(t, owner, a, artifact, role) {
  fields(a, ['id', 'kind', 'text', 'needs', 'after', 'unit'], 'Anchor')
  const name = id(a.id),
    old = t.s.records[name]?.at(-1)
  const kind = oneOf(
    a.kind ?? (role === 'dag' ? 'step' : role === 'spec' ? 'design' : 'criterion'),
    role === 'dag' ? ['step'] : role === 'spec' ? ['design', 'criterion'] : ['criterion'],
    'anchor kind',
  )
  const data = { owner, kind, text: string(a.text, 'Anchor text'), needs: needs(t.s, a.needs ?? []) }
  if (artifact) data.artifact = artifact
  if (kind === 'step') {
    data.after = ids(a.after ?? [])
    data.unit = oneOf(a.unit ?? 'other', ['commit', 'pr', 'document', 'other'], 'step unit')
  } else ensure(!('after' in a || 'unit' in a), 'Only plan steps have predecessors or units')
  if (old) {
    ensure(
      old.type === 'anchor' &&
        old.owner === owner &&
        old.kind === kind &&
        (old.artifact ?? null) === (artifact ?? null),
      'Anchor identity and owner are fixed',
    )
    if (equal(old, { type: 'anchor', ...ref(old), ...data }) && same(t.s.current[name], old)) return ref(old)
  }
  return t.publish('anchor', name, data)
}

function formulation(t, p, c) {
  const old = t.s.current[p] ? current(t.s, p, 'formulation') : null
  const criteria = unique(
    list(c.criteria ?? old?.criteria, 'Criteria').map((a) => {
      if (typeof a === 'string') {
        const prior = current(t.s, a, 'anchor')
        ensure(prior.owner === p && prior.kind === 'criterion', 'Wrong criterion owner or type')
        return a
      }
      return anchor(t, p, a, null, 'inline').id
    }),
    (x) => x,
    'criterion',
  )
  ensure(criteria.length, 'Supply at least one criterion')
  for (const k of old?.criteria || [])
    if (!criteria.includes(k) && !current(t.s, k).artifact) delete t.s.current[k]
  const data = {
    title: string(c.title ?? old?.title, 'Problem title'),
    objective: string(c.objective ?? old?.objective, 'Objective'),
    criteria,
  }
  if (old && equal(old, { ...ref(old), type: 'formulation', ...data })) {
    ensure(t.created.length, 'The formulation is unchanged')
    return ref(old) // an inline criterion alone changed
  }
  return t.publish('formulation', p, data)
}

function control(t, p, role, c) {
  const b = binding(t.s, p)
  const name = b[role] ?? id(c.id ?? p + '-' + role)
  ensure(!c.id || c.id === name, 'Controls keep their identity')
  if (!b[role]) t.unused(name)
  const old = b[role] ? current(t.s, name, 'artifact') : null
  const anchors = unique(
    list(c.anchors ?? old?.anchors.map((r) => r.id) ?? []).map((a) => {
      if (typeof a === 'string') {
        const prior = current(t.s, a, 'anchor')
        ensure(prior.artifact === name, 'Anchor belongs to another control')
        return ref(prior)
      }
      return anchor(t, p, a, name, role)
    }),
    (r) => r.id,
    'anchor',
  )
  for (const r of old?.anchors || []) if (!anchors.some((x) => x.id === r.id)) delete t.s.current[r.id]
  const data = {
    role,
    owner: p,
    anchors,
    content: content(c.content),
    needs: needs(t.s, c.needs ?? old?.needs ?? []),
    represents: [],
  }
  if (old) ensure(!equal(old, { ...ref(old), type: 'artifact', ...data }), 'The control is unchanged')
  t.publish('artifact', name, data)
  t.s.bindings[p] = { ...b, [role]: name }
}

function changeAnchor(t, p, c) {
  const old = current(t.s, c.expected.id, 'anchor')
  ensure(old.owner === p, 'This anchor belongs to another Problem')
  const { type, owner, rev, artifact, ...data } = old
  const updated = { ...data }
  for (const k of ['text', 'needs', 'after', 'unit']) if (k in c) updated[k] = c[k]
  if (artifact) {
    const ctrl = current(t.s, artifact, 'artifact')
    control(t, p, ctrl.role, {
      id: artifact,
      anchors: ctrl.anchors.map((r) => (r.id === old.id ? updated : r.id)),
      content: ctrl.content,
      needs: ctrl.needs,
    })
  } else anchor(t, p, updated, null, 'inline')
}

const problemFields = ['id', 'output', 'title', 'objective', 'criteria', 'idea', 'baseline']
export function createProblem(t, c) {
  const child = c.op === 'decompose'
  t.fields(c, [...problemFields, ...(child ? ['parent', 'expected', 'returnTo', 'use', 'retention'] : [])])
  const s = t.s,
    name = id(c.id, 'Problem'),
    out = id(c.output ?? name + '-output')
  t.unused(name)
  t.unused(out)
  ensure(out !== name, 'The output needs its own identity')
  const b = {
    id: name,
    output: out,
    retention: child ? oneOf(c.retention ?? 'trial', ['trial', 'retained'], 'retention') : 'retained',
  }
  if (child) {
    const parent = binding(s, c.parent, true)
    ensure(same(exact(c.expected), s.selection[parent.id]), 'The selected parent Idea has changed')
    string(c.reason, 'Decomposition reason')
    b.parent = parent.id
    b.returnTo = route(s, parent.id, c.returnTo)
    oneOf(c.use, ['part', 'evidence'], 'child relation')
  } else ensure(!s.version, 'A project can have only one root')
  s.bindings[name] = b
  s.essential[name] = !child
  s.heads[name] = null
  formulation(t, name, c)
  fields(c.idea, ['id', 'hypothesis'], 'Initial Idea')
  t.unused(c.idea.id)
  s.selection[name] = t.publish('idea', c.idea.id, ideaData(s, name, c.idea))
  if (c.baseline)
    s.heads[name] = t.write('artifact', out, {
      role: 'output',
      owner: name,
      represents: [],
      anchors: [],
      needs: [],
      content: content(c.baseline),
    })
  if (child) {
    const h = selection(s, c.parent),
      field = c.use === 'part' ? 'parts' : 'investigations'
    const data = ideaData(s, c.parent, { ...h, [field]: [...h[field], name] })
    s.selection[c.parent] = t.publish('idea', h.id, data)
  }
}

export function addIdea(t, c) {
  t.fields(c, ['problem', 'id', 'hypothesis', 'parts', 'investigations'])
  binding(t.s, c.problem, true)
  t.unused(c.id)
  t.publish('idea', c.id, ideaData(t.s, c.problem, c))
}

export function revise(t, c) {
  const s = t.s
  string(c.reason, 'Revision reason')
  const variants = {
    formulation: ['title', 'objective', 'criteria'],
    idea: ['hypothesis', 'parts', 'investigations'],
    selection: ['idea'],
    spec: ['id', 'anchors', 'content', 'needs'],
    dag: ['id', 'anchors', 'content', 'needs'],
    anchor: ['text', 'needs', 'after', 'unit'],
    retention: ['retention'],
    essential: ['essential'],
    route: ['returnTo'],
  }
  const kind = oneOf(c.kind, Object.keys(variants), 'revision type')
  t.fields(c, ['problem', 'kind', 'expected', ...variants[kind]])
  const p = id(c.problem),
    b = binding(s, p, !['retention', 'route'].includes(kind))
  const want =
    kind === 'selection'
      ? s.selection[p]
      : kind === 'idea' || kind === 'anchor'
        ? s.current[exact(c.expected).id]
        : ['spec', 'dag'].includes(kind)
          ? (s.current[b[kind]] ?? null)
          : s.current[p]
  ensure(
    c.expected === null ? want === null : same(exact(c.expected), want),
    'Expected the exact current revision',
  )
  if (kind === 'selection') {
    const h = get(s, c.idea, 'idea')
    ensure(h.problem === p && same(h, s.current[h.id]), 'Select a current alternative of this Problem')
    ensure(!same(h, s.selection[p]), 'This Idea is already selected')
    s.selection[p] = ref(h)
  } else if (kind === 'idea') {
    const h = get(s, c.expected, 'idea')
    ensure(h.problem === p, 'Idea belongs to another Problem')
    const data = ideaData(s, p, { ...h, ...c })
    ensure(!equal(h, { ...ref(h), type: 'idea', ...data }), 'The Idea is unchanged')
    const next = t.publish('idea', h.id, data)
    if (same(s.selection[p], h)) s.selection[p] = next
  } else if (kind === 'formulation') formulation(t, p, c)
  else if (kind === 'anchor') changeAnchor(t, p, c)
  else if (kind === 'spec' || kind === 'dag') control(t, p, kind, c)
  else if (kind === 'retention') {
    const value = oneOf(c.retention, ['trial', 'retained', 'archived'], 'retention')
    ensure(value !== b.retention, 'Retention is unchanged')
    s.bindings[p] = { ...b, retention: value }
  } else if (kind === 'essential') {
    ensure(
      typeof c.essential === 'boolean' && c.essential !== s.essential[p],
      'Choose a new essential membership',
    )
    s.essential[p] = c.essential
  } else {
    ensure(b.parent, 'The root has no return route')
    s.bindings[p] = { ...b, returnTo: route(s, b.parent, c.returnTo) }
  }
}
