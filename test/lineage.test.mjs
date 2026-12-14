import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { replay } from '../lib/core.mjs'
import { lineage } from '../lib/lineage.mjs'
import { reads, summary } from '../lib/views.mjs'
import { at } from '../lib/records.mjs'

const load = (name) =>
  replay(JSON.parse(readFileSync(new URL('../examples/' + name + '.json', import.meta.url))).commands)
const find = (map, id) => map.nodes.find((n) => n.id === id)
test('one exact increment outcome contributed to two integrations and the other part changed', () => {
  const s = load('journey-live')
  const graph = reads.lineage(s, 'app')
  assert.deepEqual(graph.roots, ['menu-parent-bet', 'new-menu'])
  assert.equal(graph.nodes.length, 5)
  assert.equal(graph.edges.length, 4)
  const shared = graph.nodes.filter((n) => n.partOf.length > 1)
  assert.deepEqual(
    shared.map((n) => n.id),
    ['menu-bet1'],
  )
  assert.deepEqual(shared[0].partOf, graph.roots)
  assert.deepEqual(
    graph.edges.filter((edge) => edge.from === shared[0].id).map((e) => e.to),
    graph.roots,
  )
  assert.equal(find(graph, 'menu-bet0').current, false)
  assert.equal(find(graph, 'renamed-key').status.ok, true)
  assert.deepEqual(JSON.parse(JSON.stringify(graph)), graph)
  assert.deepEqual(lineage(s, 'app', 'auto', 31), lineage(at(s, 31)))
  assert.equal(find(lineage(s, 'app', 'auto', 31), 'menu-parent-bet').status.ok, false)
  assert.equal(find(lineage(s, 'app', 'auto', 31), 'menu-bet1').status.ok, true)
  assert.equal(lineage(s, 'app', 'auto', 19).nodes.length, 0)
  assert.deepEqual(
    summary(s).reused.map((x) => x.result),
    shared.map((x) => x.candidate),
  )
})
test('keep reverification, failed origins and nested parts distinct from shared evidence', () => {
  const s = load('nested'),
    map = lineage(s)
  assert.equal(find(map, 'migration-b1').depth, 2)
  assert.deepEqual(find(map, 'migration-b1').partOf, ['app-b2'])
  assert.equal(find(map, 'display-b2').disposition, 'reverify')
  assert.equal(find(map, 'display-b1').partOf.length, 1)
  assert.equal(find(map, 'display-b2').partOf.length, 1)
  assert.equal(find(map, 'id-b3').priorBet, 'id-b2')
  assert.deepEqual(reads.priorAttempts(s, 'id-b3'), [
    { id: 'id-b1', disposition: 'reject' },
    { id: 'id-b2', disposition: 'reject' },
  ])
  assert.ok(!find(map, 'probe-b1'))
  const all = lineage(s, 'identity', 'attempts')
  assert.deepEqual(find(all, 'probe-b1').roots, ['id-b2'])
  assert.deepEqual(find(all, 'probe-b1').partOf, [])
  assert.equal(find(all, 'id-explore').disposition, 'unresolved')
  const optional = lineage(load('design'))
  assert.equal(optional.edges[0].use, 'evidence')
  assert.equal(optional.edges[0].outcome, 'accepted')
  assert.deepEqual(find(optional, 'format').partOf, [])
  const practice = lineage(load('practice-live'))
  assert.equal(practice.scope, 'attempts')
  assert.equal(practice.versions.length, 0)
  assert.equal(practice.attempts.length, 5)
  assert.equal(find(practice, 'submit-1-B-probe').roots.length, 4)
  assert.equal(find(practice, 'submit-1-B-probe').partOf.length, 0)
  assert.equal(find(practice, practice.roots.at(-1)).disposition, 'pending')
})
