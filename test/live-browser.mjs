/** Opt-in, real client test. No access to private projects or scored DB. */
import { start } from './harness.mjs'
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { replay } from '../lib/core.mjs'
import { all, outcome, get } from '../lib/records.mjs'
import { sourceFiles } from '../agents/context.mjs'
import { summary } from '../lib/views.mjs'
if (!process.argv.includes('--live'))
  throw new Error('Use --live to authorize local client calls for this test')
const { page, act, tap, input, form, enter, submit, tab, q, text, see, open, finish } = await start()
const out = mkdtempSync('.local/browser-live-')
console.log('Recording to', out)
async function download(what) {
  const wait = page.waitForEvent('download')
  await tap(what)
  const file = await wait
  return JSON.parse(readFileSync(await file.path()))
}
const save = (file, value) => writeFileSync(out + '/' + file + '.json', JSON.stringify(value, null, 2) + '\n')
const clarified = {
  B: 'When PATCH renames a ticket with count 3 using only a new name, reset its count to zero. Do not add a count argument.',
  C: 'Treat DELETE of an absent ticket as a successful retry. Return 204 with no response body. Keep rename behavior intact.',
}
const check = [
  'from service import handle',
  'items=[]',
  "status,item=handle('POST','/tickets',{'name':'Tea','count':3},items)",
  'assert status==201',
  "status,_=handle('PATCH','/tickets/1',{'name':'Chai'},items)",
  'assert status in (200,204)',
  "status,item=handle('GET','/tickets/1',{},items)",
  "assert status==200 and item['name']=='Chai'",
  "print('Renamed row',item)",
  "print('Delete missing',handle('DELETE','/tickets/999',{},items)[0])",
].join('\n')
async function build(round, errors) {
  const previousDoc = await download('export')
  await tap('assign')
  assert.equal(await input('start').inputValue(), 'predecessor')
  assert.equal(await input('paths').inputValue(), 'service.py')
  await enter(
    'instruction',
    'Make a minimal repair to service.py. The previous HTTP review rejected ' +
      errors.join(', ') +
      '. ' +
      (round === 1
        ? 'Check the implementation and try the other reasonable interpretation.'
        : 'Follow the new concrete child criteria and verify them against the supplied check. They supersede earlier guesses.') +
      ' Preserve all other endpoint behavior.',
  )
  for (const c of await input('returns').all()) if (!(await c.isChecked())) await c.check()
  await enter('turns', round === 1 ? '3' : '1')
  const seen = new Set(all(replay(previousDoc.commands), 'anchor').map((a) => a.text))
  const assertions = []
  if (seen.has(clarified.B)) assertions.push('assert item["count"]==0')
  if (seen.has(clarified.C)) assertions.push("assert handle('DELETE','/tickets/999',{},items)==(204,None)")
  await enter('check', [check, ...assertions].join('\n'))
  if (round === 1) await input('reviewClient').selectOption('codex')
  await submit('Review before dispatch')
  const preview = await text('#panel')
  assert.match(preview, /service.py/)
  assert.doesNotMatch(preview, /"wrong":|"target":|submit-2-C|Grader knew/)
  if (round === 1) assert.doesNotMatch(preview, /failed on submit-2|mismatch for Delete absent item/)
  for (const text of Object.values(clarified)) if (seen.has(text)) assert.ok(preview.includes(text))
  console.log('Verified preview for attempt', round)
  await input('approved').check()
  await submit()
  await act('run-practice').or(page.locator('.job-card .note.warn')).first().waitFor({ timeout: 150000 })
  if (!(await act('run-practice').count())) throw new Error(await text('.job-card'))
  await tap('run-practice')
  await submit()
  await page
    .getByText(/^HTTP (confirmed|mismatch)/)
    .first()
    .waitFor()
  const run = await download('download-job')
  save('run-' + round, run)
  const { candidate } = run
  const { reply } = candidate.practice
  console.log(
    'Actual clients',
    run.turns.map((t) => [t.role, t.model]),
    'local check',
    candidate.verification?.status,
    'HTTP feedback',
    reply,
  )
  assert.equal(candidate.verification.status, 'passed')
  assert.ok(run.usage.tokens > 0)
  assert.equal(run.status, 'ready')
  await page.screenshot({ path: out + '/run-' + round + '.png', fullPage: true })
  await tap('record-job')
  await submit()
  await see('Judge check')
  const doc = await download('export')
  save('phase-' + round, doc)
  const s = replay(doc.commands)
  assert.equal(summary(s).improvements, 0)
  const o = outcome(s, run.pins ? run.request.bet : '')
  assert.deepEqual(sourceFiles(get(s, o.candidate).content), candidate.files)
  assert.equal(get(s, o.candidate).content.snapshot, candidate.snapshot)
  assert.deepEqual(JSON.parse(get(s, { id: o.evidence[0], rev: 1 }).content.text).practice.reply, reply)
  return { doc, reply, bet: run.request.bet }
}

try {
  await open()
  const phases = []
  const resume = Number(process.argv.find((x) => x.startsWith('--resume='))?.split('=')[1] ?? 0)
  if (resume) {
    for (let i = 1; i <= resume; i++) {
      const doc = JSON.parse(readFileSync(out + '/phase-' + i + '.json', 'utf8'))
      const job = JSON.parse(readFileSync(out + '/run-' + i + '.json', 'utf8'))
      phases.push({ doc, reply: job.candidate.practice.reply, bet: job.request.bet })
    }
    await tap('projects')
    await q('#import').setInputFiles(out + '/phase-' + resume + '.json')
    await form.waitFor({ state: 'hidden' })
    await tab('results')
    await see('Judge check')
  } else {
    await tab('lab')
    await tap('pair', '4')
    await tap('practice', 'veil-tickets-team')
    await see('Design a Bet')
    await submit()
    await see('Results Sheet')
    phases.push(await build(1, ['B']))
  }
  while (!phases.at(-1).reply.confirmed && phases.length < 5) {
    const first = phases.at(-1)
    if (!first.reply.errors.length) break
    await tap('judge')
    await input('verdict').selectOption('fail')
    await enter('reason', 'The isolated HTTP reviewer still reports ' + first.reply.errors.join(', ') + '.')
    await submit()
    await tap('settle')
    await input('disposition').selectOption('reject')
    await enter('reason', 'The complete contract is still unconfirmed.')
    await submit()
    const target = first.reply.errors[0]
    await tap('node', target)
    const earlier = all(replay(first.doc.commands), 'judgment').find((j) =>
      j.text?.includes('retain the corrected rename behavior'),
    )
    if (earlier && target === 'B' && phases.length === 2) {
      await tab('intent')
      await tap('decision', earlier.id)
      await input('disposition').selectOption('dismiss')
      await enter(
        'reason',
        'The trace still shows the original count. The earlier note assumed the change had worked.',
      )
      await submit()
    }
    assert.ok(clarified[target], 'Choose an operator clarification for the new mismatch')
    await tap('add-intent')
    await input('mode').selectOption('note')
    await enter('text', 'Practice HTTP feedback · ' + target + '. ' + clarified[target])
    await submit()
    if (!all(replay(first.doc.commands), 'anchor').some((a) => a.text === clarified[target])) {
      await tap('add-intent')
      await input('mode').selectOption('add')
      await enter('text', clarified[target])
      await enter('reason', 'The operator supplied an example after the HTTP rejection.')
      await input('basis')
        .first()
        .evaluate((el) => (el.closest('details').open = true))
      await input('basis').first().check()
      await submit()
    }
    await tap('node', 'app')
    await tab('intent')
    const fid = all(replay((await download('export')).commands), 'judgment')
      .filter((j) => j.kind === 'feedback')
      .at(-1).id
    await tap('correct', fid)
    await enter('procedure', 'Repeat the complete HTTP review, including the rename check.')
    await submit()
    await see('Results Sheet')
    phases.push(await build(phases.length + 1, first.reply.errors))
  }
  const latest = phases.at(-1)
  const doc = latest.doc
  await page.reload()
  await see('Results Sheet')
  assert.deepEqual((await download('export')).commands, doc.commands)
  assert.equal(latest.reply.confirmed, true)
  doc.name = 'Tickets · practice with coding agents'
  doc.description =
    'A browser-driven live practice run from the first disclosed error. Scripted operator clarifications and extra checks are outside the scored pilot. No acceptance was recorded.'
  for (const { doc: phase, reply, bet } of phases)
    doc.marks.push({
      version: phase.commands.length,
      title: reply.confirmed ? 'HTTP confirmation' : 'Practice mismatch · ' + reply.errors.join(', '),
      note: reply.confirmed
        ? 'Practice confirmed the candidate. Human judgment is still open.'
        : 'The isolated HTTP reviewer disclosed ' + reply.errors.join(', ') + '.',
      problem: 'app',
      bet,
    })
  replay(doc.commands)
  save('practice-live', doc)
  console.log(
    'Confirmed outside the pilot, retained exact evidence, verified reload. No change to scored results.',
  )
} catch (e) {
  await page.screenshot({ path: out + '/failure.png' })
  console.error((await text()).slice(-850))
  throw e
} finally {
  await finish()
}
