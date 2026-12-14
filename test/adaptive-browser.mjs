// Ordinary local server, ordinary operator UI. No model calls without --live.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { Author } from '../tools/author.mjs'
import { Library } from '../local/store.mjs'
import { answered } from '../lib/questions.mjs'
import { summary } from '../lib/views.mjs'
import { replay } from '../lib/core.mjs'
import { verify } from '../agents/run.mjs'
import { materialized } from '../agents/context.mjs'
import { start } from './harness.mjs'

const live = process.argv.includes('--live')
const answer =
  'Strip the first question mark and everything after it. Keep the remaining path exactly as supplied. Count /tea and /tea?ref=home together under /tea.'
const calls = []
const mock = async ({ role, client, prompt }) => {
  calls.push(role)
  const outputs = {
    lead: prompt.includes(answer)
      ? { action: 'code', instruction: 'Implement the clarified rule.', reason: 'The choice was supplied.' }
      : {
          action: 'ask',
          reason: 'Both rules pass the example.',
          question: 'Should I count /tea?x and /tea as the same page?',
          subject: 'query-criterion@1',
        },
    worker: {
      files: {
        'main.py':
          "def counts(visits):\n    totals = {}\n    for visit in visits:\n        key = visit.split('?', 1)[0]\n        totals[key] = totals.get(key, 0) + 1\n    return totals\n",
      },
      summary: 'Count by the prefix before the query.',
    },
    reviewer: { verdict: 'pass', reason: 'Inputs are grouped according to the saved answer.' },
  }
  if (role === 'lead' && prompt.includes('First do a trial') && prompt.includes('"currentCandidate":null'))
    outputs.lead = { action: 'probe', instruction: 'Try the current check.', reason: 'Look for evidence.' }
  return {
    client,
    model: 'fixture',
    text: JSON.stringify(outputs[role]),
    usd: 0.01,
    usage: { input: 20, output: 8 },
  }
}
const a = new Author(
  'When is it the same page?',
  'A live coordinator asks about an ambiguous requirement. A scripted operator supplies an answer. A worker proposes a change and a separate reviewer checks it. Human acceptance is open.',
)
  .init(
    'Count visits',
    'Implement counts(visits) in main.py. A visit is an absolute page path, optionally including a query string. Return a dictionary of page names to integer visit counts.',
    'Empty input gives {}. Two visits to /tea and one to /coffee give 2 and 1. Group page names according to the owner’s rule.',
    'Accumulate counts by page key.',
  )
  .design('app', 'Clarify the page identity rule before choosing dictionary keys.')
  .part(
    'app',
    'query',
    'Query strings',
    'Do query parameters identify a distinct page?',
    'Get the product owner’s rule for whether /tea and /tea?ref=home share a count before implementing. Use the owner’s reply if present.',
    'Check the query rule against an explicit example.',
    { use: 'evidence' },
  )
  .open(
    'app',
    'page-counts',
    'One counter per page, even with mixed traffic.',
    'Call counts on a small interleaved list and compare the dictionary.',
  )
  .mark(
    'An open question',
    'The examples specify counts on plain paths. They leave the query rule open.',
    'query',
  )
const initial = a.export()
const { dir, page, base, open, enter, submit, act, form, input, tap, tab, text, see, finish } = await start(
  live ? {} : { provider: mock },
)
const db = new Library(dir)
const projectId = 'page-views'
db.create({ trace: initial, projectId })
mkdirSync('.local/adaptive', { recursive: true })
const out = live ? mkdtempSync('.local/adaptive/signed-') : '.local/adaptive'
const save = (name, v) => writeFileSync(join(out, name + '.json'), JSON.stringify(v, null, 2) + '\n')
const shot = (name) => page.screenshot({ path: join(out, name + '.png') })
const limit = live ? 135000 : 14000
const check =
  "from main import counts\nassert counts([]) == {}\nassert counts(['/tea', '/coffee', '/tea']) == {'/tea': 2, '/coffee': 1}\nprint('plain paths passed')"
const extra = "\nassert counts(['/tea?ref=home', '/tea']) == {'/tea': 2}\nprint('query rule passed')"
const load = () => db.runs(projectId).sort((a, b) => a.started - b.started)
try {
  console.log('Adaptive exercise ·', live ? 'connected client' : 'fixture', out)
  await open(base + '#project=' + projectId + '&p=app&tab=agents')
  await tap('role', 'adaptive')
  await enter('check', check)
  await enter('seconds', '110')
  await enter('turns', '6')
  await enter('cost', '0.45')
  await enter('tokenCap', '40000')
  await enter(
    'instruction',
    'Implement counts(visits) in main.py for this small website. Use only standard Python. Respect the page identity investigation and ask me about any unresolved product decision before writing code. Have the final candidate reviewed.',
  )
  await submit('Review before dispatch')
  assert.equal(load().length, 0)
  await input('approved').check()
  await submit()
  await act('answer-question').waitFor({ timeout: limit })
  await page.reload()
  await act('answer-question').waitFor()
  const [first] = load()
  assert.equal(first.status, 'question')
  assert.equal(first.turns.length, 1)
  assert.equal(first.candidates.length, 0)
  assert.equal(db.load(projectId).state.version, initial.commands.length)
  console.log('Coordinator asked about', first.question.subject, first.question.text)
  await shot('question')
  await tab('queue')
  await see('Answer needed')
  assert.equal(await act('block').count(), 0)
  await tap('queue-next', 'app')
  if (!live) {
    await act('answer-question').waitFor()
    db.apply(projectId, {
      expectedVersion: 4,
      commandId: 'parallel',
      command: {
        op: 'review',
        kind: 'feedback',
        subject: { id: 'app', rev: 1 },
        id: 'additional',
        text: 'Keep letter case identical.',
      },
    })
    await page.reload()
    await see('Other intent changed')
    assert.doesNotMatch(await text(), /only be recorded as late evidence/)
  }
  await tap('answer-question')
  if (!live) await see('The target is still current')
  await enter('answer', answer)
  await submit()
  await act('use-answer').waitFor()
  await page.reload()
  await act('use-answer').waitFor()
  const s = db.load(projectId).state
  const reply = answered(s, first)
  assert.equal(reply.text, answer)
  assert.equal(load().length, 1)
  await tap('use-answer')
  assert.equal(await input('check').inputValue(), check)
  assert.equal(await input('cost').inputValue(), '0.45')
  await enter('check', check + extra)
  await submit('Review before dispatch')
  assert.match(await form.innerText(), /Strip the first question mark/)
  assert.equal(await input('approved').isChecked(), false)
  await form.locator('[type=submit]').click()
  assert.equal(load().length, 1)
  await tap('edit-assignment')
  await submit('Review before dispatch')
  assert.equal(await input('approved').isChecked(), false)
  await input('approved').check()
  await submit()
  await act('record-job').waitFor({ timeout: limit })
  const jobs = load()
  assert.equal(jobs.length, 2)
  const [, next] = jobs
  assert.equal(next.status, 'ready', next.error)
  assert.ok(next.publicData.intent.some((x) => x.feedback.id === reply.id))
  assert.equal(next.candidate.verification.status, 'passed')
  assert.equal(next.candidate.review.verdict, 'pass')
  const unseen = await verify(
    materialized(next),
    "from main import counts\nassert counts(['/Tea?x?y','/Tea','/tea','/tea?x','/tea/']) == {'/Tea':2, '/tea':2,'/tea/':1}",
  )
  assert.equal(unseen.status, 'passed')
  await shot('ready')
  await tap('record-job')
  await submit()
  await see('Judge check')
  await page.reload()
  await see('Judge check')
  const file = page.waitForEvent('download')
  await tap('export')
  const doc = JSON.parse(readFileSync(await (await file).path(), 'utf8'))
  assert.equal(summary(replay(doc.commands)).improvements, 0)
  await tab('agents')
  await tap('job', first.id)
  await see('Recorded answer')
  await page.reload()
  await see('Recorded answer')
  assert.ok(page.url().includes('run=' + first.id))
  assert.equal(await act('use-answer').count(), 0)
  doc.marks.push(
    {
      version: s.version,
      title: 'The operator answers',
      note: 'The coordinator paused before any worker call. The answer was saved as feedback on the exact subject. No work restarted automatically.',
      problem: 'app',
      bet: 'page-counts',
    },
    {
      version: doc.commands.length,
      title: 'The new candidate',
      note: 'The operator added a query example and approved a new assignment. The candidate passed its check. Judge the result yourself.',
      problem: 'app',
      bet: 'page-counts',
    },
  )
  save('clarify-live', doc)
  save('jobs', jobs)
  if (!live) {
    assert.deepEqual(calls, ['lead', 'lead', 'worker', 'reviewer'])
    db.create({ trace: initial, projectId: 'trial-first' })
    await open(base + '#project=trial-first&p=app&tab=agents')
    await tap('role', 'adaptive')
    await enter('instruction', 'First do a trial under the known rule.')
    await enter('check', check)
    await submit('Review before dispatch')
    await input('approved').check()
    await submit()
    await act('answer-question').waitFor({ timeout: limit })
    await see('Record with decision')
    assert.ok(await act('answer-question').evaluate((b) => b.classList.contains('primary')))
    assert.equal(await act('record-job').evaluate((b) => b.classList.contains('primary')), false)
    await tap('record-job')
    await see('Why can this outcome be judged without answering?')
    await form.locator('[type=submit]').click()
    assert.equal(db.load('trial-first').state.version, 4)
    await enter('questionReason', 'Record the incomplete result for a rejection.')
    await submit()
    await see('Record the incomplete result for a rejection.')
    await see('Judge check')
    assert.equal(db.load('trial-first').state.heads.app, null)
  }
  console.log(
    'User clarification, reload, separate approval, independent review, additional cases and human judgment boundary passed',
    jobs.map((j) => [j.turns.map((t) => t.role), j.usage.tokens]),
  )
} catch (err) {
  save('partial', load())
  await shot('failure')
  console.error((await text()).slice(-950))
  throw err
} finally {
  await finish()
}
