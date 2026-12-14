import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { lesson, assignment, draft, filteredReply } from '../eval/episode.mjs'
import { pairedSummary } from '../lib/measure.mjs'
import { compareBets, summary } from '../lib/views.mjs'
import { replay } from '../lib/core.mjs'
import { all, get, once } from '../lib/records.mjs'
import { sourceFiles } from '../agents/context.mjs'
import { examples } from '../tools/examples.mjs'

const task = {
  prompt: 'Build an HTTP counter.',
  resource: 'books',
  choices: [
    { id: 'A', label: 'Order' },
    { id: 'B', label: 'Rename' },
  ],
  protocol: 'A|B',
  rate: 10000,
  caps: { credits: 6, reviews: 2 },
}
const attempt = (errors) => ({
  reply: { confirmed: false, group: 1, errors, secret: 'UNSEEN' },
  roles: [{ role: 'worker', usage: { input: 80 } }],
  source: 'def handle(): pass',
})
const input = { seconds: 30, task, remainingTokens: 59000 }
const read = (file) => JSON.parse(readFileSync(new URL('../' + file, import.meta.url)))
test('reconstructions restrict replies to the public view, direct submissions never invent research', () => {
  for (const errors of [[['A'], ['A']], [['A'], ['B']], [[]], [['X']]]) {
    const attempts = errors.map(attempt)
    const direct = lesson(task, attempts, false, 'direct').a.s
    assert.equal(all(direct, 'bet').length, attempts.length)
    assert.equal(all(direct, 'return').length, 0)
    const team = lesson(task, attempts).a.s
    assert.doesNotMatch(JSON.stringify(team), /UNSEEN|Only this disclosed interpretation changed/)
    assert.doesNotMatch(JSON.stringify(direct), /UNSEEN/)
    assert.equal(summary(team).improvements, 0)
    const job = assignment({ ...input, attempts })
    assert.doesNotMatch(JSON.stringify(job.publicData), /UNSEEN|target|seed|Grader knew/)
    if (errors[1]?.[0] === 'A') assert.match(JSON.stringify(job.publicData), /failed again/)
  }
  assert.deepEqual(Object.keys(filteredReply(attempt([]).reply)).sort(), ['confirmed', 'errors', 'group'])
})
test('a killed or unmetered team call flags unknown billing and retains all earlier paid work', async () => {
  let calls = 0
  const job = await draft(
    { ...input, attempts: [] },
    {
      call: async () => {
        if (calls++ === 0)
          return {
            text: '{"strategy":"Use a dict"}',
            usage: { input: 123, output: 45 },
            client: 'claude',
            model: 'haiku',
            usd: 0.001,
          }
        throw new Error('Client stopped')
      },
    },
  )
  assert.equal(job.usage.incomplete, true)
  assert.equal(job.usage.tokens, 168)
  assert.equal(job.roles.length, 2)
  assert.ok(job.roles[1].failed)
  assert.ok(job.roles.every((t) => t.promptHash.startsWith('sha256:')))
  assert.equal(job.source, null)
})
test('matched task claims follow the actual records and fall back for incomplete meters', () => {
  const s = read('eval/scores.json')
  for (const cohort of [s, s.validation, s.alternatives]) {
    for (const { direct } of cohort.pairs) {
      assert.equal(direct.audit.initialInstruction, true)
      assert.equal(direct.audit.hashMatched, cohort !== s)
    }
  }
  const w = pairedSummary(s.pairs)
  assert.deepEqual(w.teamOnly, ['games'])
  assert.deepEqual(w.neither, ['tickets'])
  assert.equal(w.both.length, 6)
  assert.equal(w.team.tokens, 354782)
  assert.equal(w.direct.tokens, 100879)
  assert.equal(w.team.regressions + w.direct.regressions, 0)
  assert.equal(w.team.fixes, 3)
  assert.equal(w.direct.fixes, 4)
  s.pairs[0].direct.incomplete = true
  s.pairs[0].team.success = false
  const changed = pairedSummary(s.pairs)
  assert.equal(changed.ratio, null)
  assert.equal(changed.team.wins, 6)
  assert.deepEqual(changed.directOnly, ['drinks'])
  delete s.pairs[0].direct
  assert.throws(() => pairedSummary(s.pairs), /Incomplete/)
})
test('the live practice record keeps all failures and evidence on exact source snapshots', () => {
  const s = replay(read('examples/practice-live.json').commands)
  const attempts = all(s, 'outcome').filter((o) => o.source)
  const reviews = attempts.map((o) => {
    const evidence = JSON.parse(once(s, o.evidence[0], 'evidence').content.text)
    const content = get(s, o.candidate).content
    const files = sourceFiles(content)
    assert.equal(createHash('sha256').update(files['service.py']).digest('hex'), evidence.practice.sourceHash)
    assert.equal(content.snapshot, evidence.snapshot)
    assert.equal(evidence.checkedFiles, content.snapshot)
    return evidence.practice.reply
  })
  assert.deepEqual(
    reviews.map((r) => r.errors),
    [['B'], ['B'], ['C'], []],
  )
  assert.ok(reviews.at(-1).confirmed)
  assert.equal(summary(s).improvements, 0)
  const diff = compareBets(s, attempts.at(-2).bet, attempts.at(-1).bet)
  assert.deepEqual(
    diff.criteria.map((x) => get(s, x.after).owner),
    ['C'],
  )
})
test('the composition comparison uses exact versions across nested contributions', () => {
  const s = examples.nested().s
  const d = compareBets(s, 'app-b1', 'app-b2')
  assert.ok(d.related)
  assert.deepEqual(Object.fromEntries(d.contributions.map((k) => [k.child, k.change])), {
    identity: 'changed',
    increment: 'reused',
    display: 'reverified',
    compatibility: 'added',
    migration: 'added',
  })
  assert.equal(d.contributions.find((x) => x.child === 'migration').after[0].depth, 2)
  assert.throws(() => compareBets(s, 'id-b3', 'app-b2'), /same Problem/)
  assert.throws(() => compareBets(s, 'app-b2', 'app-b1'), /earlier/)
})

test('the fixed second cohort reports failed episodes, pending work and incomplete usage without a ratio', () => {
  const s = read('eval/scores.json')
  const { team, direct, neither, directOnly, ratio } = pairedSummary(s.validation.pairs)
  assert.equal(s.verified, 72)
  assert.equal(team.wins, 4)
  assert.equal(direct.wins, 6)
  assert.equal(team.tokens, 415004)
  assert.equal(team.withheld, 2)
  assert.equal(team.lateTokens, 0)
  assert.equal(Math.round(team.seconds * 1000), 587173)
  assert.equal(
    s.validation.pairs.reduce((n, r) => n + r.team.audit.contexts, 0),
    14,
  )
  assert.equal(
    s.validation.pairs.reduce((n, r) => n + r.team.audit.matched, 0),
    30,
  )
  assert.equal(
    s.validation.pairs.reduce((n, r) => n + r.team.audit.unavailable, 0),
    16,
  )
  assert.equal(direct.tokens, 107800)
  assert.equal(ratio, null)
  assert.deepEqual(neither, ['tools', 'snacks'])
  assert.deepEqual(directOnly, ['bikes', 'pets'])
  for (const row of s.validation.pairs) {
    for (const run of [row.team, row.direct]) {
      const graded = run.attempts.flatMap((a) => a.usage).reduce((n, m) => n + m.tokens, 0)
      assert.equal(graded + run.unattributedTokens, run.tokens)
      const doc = read('examples/' + run.example + '.json')
      const state = replay(doc.commands)
      const submitted = all(state, 'outcome').filter((o) => o.candidate)
      assert.equal(submitted.length, run.attempts.length)
      if (run.incomplete) {
        assert.ok(['bikes', 'snacks'].includes(row.resource))
        assert.equal(run.success, false)
        assert.equal(
          run.unsubmitted.calls.reduce((n, m) => n + (m.tokens ?? 0), 0),
          run.unattributedTokens,
        )
        assert.match(run.unsubmitted.reason, /withheld/)
        if (row.resource === 'bikes') {
          assert.equal(run.unsubmitted.drafts.length, 2)
          assert.ok(run.unsubmitted.drafts.every((d) => d.postHocPass))
          assert.equal(run.attempts.length, 0)
        }
      }
    }
  }
})

import { verify, hash } from '../agents/run.mjs'
import { demos, demonstration } from '../local/demo.mjs'
import { sourceOf } from '../local/source.mjs'

test('all recorded client logs attach to exact candidate files and original contexts', () => {
  const counts = []
  for (const name of demos) {
    const { trace, jobs } = demonstration(name)
    const s = replay(trace.commands)
    counts.push(jobs.length)
    for (const job of jobs) {
      assert.equal(hash(job.publicData), job.contextHash)
      assert.equal(
        job.turns.flatMap((t) => Object.values(t.usage)).reduce((n, k) => n + k, 0),
        job.usage.tokens,
      )
      if (job.candidate) {
        const files = sourceOf(s, job.request.problem, job.request.bet)
        assert.equal(hash(files), job.candidate.snapshot)
        assert.equal(job.candidate.checkedFiles, job.candidate.snapshot)
      }
    }
  }
  assert.deepEqual(counts, [1, 4, 6, 2])
})
test('real coding journey preserves increment, replaces identity, and separates all four-event shared-name sequences', async () => {
  const { trace, jobs } = demonstration('journey-live')
  const s = replay(trace.commands)
  const changes = compareBets(s, 'menu-parent-bet', 'new-menu')
  assert.deepEqual(
    changes.contributions.map((r) => r.change),
    ['changed', 'reused'],
  )
  assert.equal(summary(s).openFeedback, 0)
  assert.equal(all(s, 'bet').filter((b) => b.problem.id === 'menu-child1').length, 1)
  assert.equal(jobs.filter((j) => j.request.mode === 'team' && j.review.verdict === 'pass').length, 2)
  const first = sourceOf(s, 'app', 'menu-parent-bet'),
    second = sourceOf(s, 'app')
  assert.equal(first['increment.mjs'], second['increment.mjs'])
  assert.notEqual(first['identity.mjs'], second['identity.mjs'])
  assert.equal(first['identity.mjs'], sourceOf(s, 'menu-child0', 'menu-bet0')['identity.mjs'])
  assert.equal(second['identity.mjs'], sourceOf(s, 'menu-child0')['identity.mjs'])
  const challenge = `import {count} from './counter.mjs'
import assert from 'node:assert/strict'
for(let bits=0;bits<16;bits++){
  const events = Array.from({length:4},(_,i)=>({drink:{id:bits>>i&1?7:8,name:'Chai'}}))
  const a=events.filter(row=>row.drink.id===7).length
  const c=count(events)
  assert.equal(c.get(7)??0,a)
  assert.equal(c.get(8)??0,4-a)
}`
  assert.equal((await verify(first, challenge, { runtime: 'node' })).status, 'failed')
  const last = await verify(second, challenge, { runtime: 'node' })
  assert.equal(last.status, 'passed', last.output)
  for (const job of jobs.filter((j) => j.candidate)) {
    const actual = await verify(sourceOf(s, job.request.problem, job.request.bet), job.request.check, {
      runtime: 'node',
    })
    assert.deepEqual(actual, job.candidate.verification)
  }
})

import { assembleAlternative } from '../agents/alternatives.mjs'
test('all eight recorded alternatives pairs preserve the implementation and charge only the initial worker', () => {
  const s = read('eval/scores.json').alternatives
  assert.equal(s.policy, 'alternatives')
  const { team, direct, teamOnly, directOnly } = pairedSummary(s.pairs)
  assert.deepEqual([team.wins, direct.wins, team.regressions], [4, 3, 1])
  assert.deepEqual([team.tokens, direct.tokens], [81427, 134017])
  assert.deepEqual(teamOnly, ['podcasts', 'cities'])
  assert.deepEqual(directOnly, ['flowers'])
  for (const row of s.pairs) {
    const [a, b] = row.team.attempts
    assert.equal(row.team.audit.matched, 1)
    assert.equal(row.team.audit.unavailable, 0)
    assert.deepEqual(
      a.usage.map((x) => x.role),
      ['worker'],
    )
    assert.deepEqual(b.usage, [{ role: 'Apply disclosed flags', tokens: 0 }])
    assert.equal(a.alternatives.bodyHash, b.alternatives.bodyHash)
    assert.deepEqual(b.alternatives.changed, a.reply.errors)
    for (const key of Object.keys(a.alternatives.flags)) {
      assert.equal(a.alternatives.flags[key], false)
      assert.equal(b.alternatives.flags[key], a.reply.errors.includes(key))
    }
    for (const run of [row.team, row.direct]) {
      const state = replay(read('examples/' + run.example + '.json').commands)
      assert.equal(all(state, 'outcome').filter((o) => o.candidate).length, run.attempts.length)
      assert.equal(all(state, 'return').length, 0)
      assert.equal(all(state, 'bet').length, run.attempts.length)
      assert.ok(!all(state, 'judgment').some((j) => j.verdict === 'pass'))
    }
  }
})
test('an alternatives policy charges one worker, only touches disclosed switches and never calls a model for a second submission', async () => {
  const context = {
    ...input,
    policy: 'alternatives',
    task: {
      ...task,
      choices: [
        { id: 'X', label: 'Preference X' },
        { id: 'Y', label: 'Preference Y' },
      ],
      protocol: 'X|Y',
    },
  }
  let calls = 0
  const options = {
    call: async (x) => {
      calls++
      assert.equal(x.role, 'worker')
      assert.match(x.prompt, /Preference Y/)
      assert.doesNotMatch(x.prompt, /target|seed|UNSEEN|wrong|404|204|alphabetical|reset to zero/)
      return {
        client: 'claude',
        model: 'haiku',
        usage: { input: 500, output: 50 },
        usd: 0.01,
        text: JSON.stringify({
          summary: 'X or Y',
          files: { 'service.py': 'def respond(k): return INTENT_ALT[k]\n' },
        }),
      }
    },
  }
  const first = await draft({ ...context, attempts: [] }, options)
  assert.equal(first.usage.tokens, 550)
  assert.deepEqual(first.alternatives.flags, { X: false, Y: false })
  const attempts = [{ ...first, reply: { confirmed: false, errors: ['X'], group: 1, secret: 'UNSEEN' } }]
  const second = await draft({ ...context, attempts }, options)
  assert.deepEqual(second.alternatives.flags, { X: true, Y: false })
  assert.notEqual(first.source, second.source)
  assert.equal(first.alternatives.bodyHash, second.alternatives.bodyHash)
  assert.equal(
    first.source.slice(first.source.indexOf('\n')),
    second.source.slice(second.source.indexOf('\n')),
  )
  assert.equal(calls, 1)
  assert.equal(second.usage.tokens, 0)
  assert.throws(() => assembleAlternative(context.task.choices, attempts, 'bypass'))
  assert.throws(() => assembleAlternative(context.task.choices, [{ ...attempts[0], source: 'changed' }]))
  assert.throws(() =>
    assembleAlternative(context.task.choices, [
      { ...attempts[0], reply: { confirmed: false, errors: ['Z'] } },
    ]),
  )
})
