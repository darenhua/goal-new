import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { replay } from '../lib/core.mjs'
import { reviewReport } from '../lib/report.mjs'
import { at } from '../lib/records.mjs'

const read = (file) => JSON.parse(readFileSync(new URL('../' + file + '.json', import.meta.url)))
const example = (id) => replay(read('examples/' + id).commands)
test('project handoff compares endpoints and counts only later decisions, with earlier reuse', () => {
  const s = example('journey-live'),
    jobs = read('evidence/runs/journey-live')
  const r = reviewReport(s, undefined, jobs)
  assert.equal(r.since, 23)
  assert.equal(r.version, 39)
  assert.deepEqual(
    r.decisions.map((x) => x.bet),
    ['renamed-key', 'new-menu'],
  )
  assert.deepEqual(
    r.reused.map((x) => [x.earlier, x.bet, x.producedBy]),
    [['menu-parent-bet', 'new-menu', 'menu-bet1']],
  )
  assert.equal(r.problems.find((p) => p.problem === 'menu-child1').retained, true)
  const identity = r.problems.find((p) => p.problem === 'menu-child0')
  assert.equal(identity.criteria[0].before.ref.rev, 1)
  assert.equal(identity.criteria[0].after.ref.rev, 2)
  assert.equal(identity.selection.after.id, 'stable-key')
  assert.equal(r.issues[0].decision, 'resolved')
  assert.equal(r.assignments.tokens, 88516)
  assert.equal(r.assignments.passed, 5)
  assert.deepEqual(r.attention, [])
  const noChange = reviewReport(s, 39, jobs)
  assert.deepEqual(noChange.assignments, r.assignments)
  assert.deepEqual(noChange.decisions, [])
  assert.deepEqual(noChange.issues, [])
  assert.deepEqual(noChange.reused, [])
  assert.ok(noChange.problems.every((x) => x.retained))
  assert.throws(() => reviewReport(s, -1))
  assert.throws(() => reviewReport(s, 40))
  assert.throws(() => reviewReport(s, 0.5))
  assert.doesNotMatch(
    JSON.stringify(r),
    /import assert|node:assert|publicCheck|checkedFiles|publicData|instruction|strategy|readFiles/,
  )
})
test('suspended claims and open decisions stay visible before repair and after later edits', () => {
  const s = at(example('journey-live'), 31)
  const r = reviewReport(s, 23)
  assert.equal(r.issues[0].open, true)
  assert.deepEqual(
    r.problems.filter((x) => x.after.status === 'stale').map((x) => x.problem),
    ['app', 'menu-child0'],
  )
  assert.ok(r.problems[0].after.path.length > 0)
  assert.deepEqual(
    r.openBets.map((x) => x.id),
    ['new-menu', 'renamed-key'],
  )
  const then = reviewReport(s, 31)
  assert.deepEqual(then.issues, r.issues)
  assert.deepEqual(
    then.problems.filter((x) => x.retained).map((x) => x.problem),
    ['menu-child1'],
  )
  const practice = reviewReport(example('practice-live'))
  assert.equal(practice.since, 0)
  assert.equal(practice.decisions.filter((x) => x.disposition === 'reject').length, 4)
  assert.equal(practice.reused.length, 0)
  assert.deepEqual(practice.attention, ['app'])
  assert.equal(practice.openBets[0].recorded, true)
  const nested = reviewReport(example('nested'))
  assert.equal(nested.decisions.filter((x) => x.disposition === 'reverify').length, 1)
  assert.deepEqual(
    nested.reused.map((x) => x.child),
    ['increment'],
  )
})
test('unbound checks never earn passed status and unknown meters remain separate', () => {
  const jobs = read('evidence/runs/journey-live')
  jobs[0].candidate.checkedFiles = 'changed'
  jobs[1].usage.incomplete = true
  const r = reviewReport(example('journey-live'), 0, jobs)
  assert.equal(r.assignments.passed, 4)
  assert.equal(r.assignments.rows[0].check, 'unbound')
  assert.equal(r.assignments.incomplete, 1)
  assert.equal(r.assignments.checked, 5)
})
