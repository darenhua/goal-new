/**
 * Drive the four manual paths through visible controls. Reads of the underlying
 * store verify the persisted results. All writes use forms, including decisions.
 * Only the small programs constructed here are executed as part of these checks.
 */
import assert from 'node:assert/strict'
import { start } from './harness.mjs'
import { Library } from '../local/store.mjs'
import { all, get, key, once, outcome, selection } from '../lib/records.mjs'
import { compareBets, summary, temporal, tree } from '../lib/views.mjs'
import { verify } from '../agents/run.mjs'
import { mkdirSync } from 'node:fs'
const { page, dir, tap, input, form, enter, submit, tab, q, text, see, open, finish } = await start({
  agents: false,
})
const db = new Library(dir)
const hash = (field) => new URLSearchParams(new URL(page.url()).hash.slice(1)).get(field)
const state = () => db.load(hash('project')).state
const node = (k) => tap('node', k)
const replacement = 'Revise the approach after observing a mismatch.'
const reason = () => enter('reason', replacement)
const title = (k) => get(state(), state().current[k]).title
async function recordTrace(letter) {
  const url = page.url()
  const previous = state()
  await page.reload()
  await page.locator('h1').first().waitFor()
  assert.equal(page.url(), url)
  assert.deepEqual(state(), previous)
  const file = page.waitForEvent('download')
  await tap('export')
  mkdirSync('.local/workflows', { recursive: true, mode: 0o700 })
  await (await file).saveAs('.local/workflows/' + letter + '.json')
  console.log(
    'Manual workflow',
    letter,
    '·',
    previous.version,
    'edits ·',
    summary(previous).improvements,
    'advances',
  )
}
async function fields(t, objective, criterion, hypothesis) {
  for (const [k, value] of Object.entries({ title: t, objective, criterion, hypothesis }))
    await enter(k, value)
}
async function root(...values) {
  await tap('new')
  await fields(...values)
  await submit()
  await see(values[0])
}
async function child(
  values,
  { destination = false, study = false, trial = false, admit = false, basis = [] } = {},
) {
  await tap('part')
  if (destination) await submit('Add child Problem')
  await fields(...values)
  if (study) await input('use').selectOption('evidence')
  if (trial) await input('retention').selectOption('trial')
  await checkList('basis', basis)
  await submit()
  await see(values[0])
  const id = hash('p')
  assert.equal(title(id), values[0])
  if (admit) {
    await tap('essential', 'yes')
    await enter('reason', 'This must continue to work after every integration.')
    await submit()
  }
  return id
}
async function checkList(field, items) {
  for (const id of items) {
    const box = form.locator('[name="' + field + '"][value="' + id + '"]')
    await box.evaluate((el) => {
      for (let n = el; n; n = n.parentElement) if (n.tagName === 'DETAILS') n.open = true
    })
    await box.check()
  }
}
async function idea(text, basis = []) {
  await tab('space')
  await tap('idea')
  await enter('hypothesis', text)
  await checkList('basis', basis)
  await submit('Alternative Ideas')
  const block = form.locator('.pick-block').filter({ hasText: text })
  await block.locator('[data-act=select-idea]').click()
  await reason()
  await checkList('basis', basis)
  await submit()
  assert.equal(selection(state(), hash('p')).hypothesis, text)
}
async function bet(
  procedure,
  { purpose, parent, integrate, why, feedback = [], needs = [], basis = [], steps = [] } = {},
) {
  await tab('space')
  await tap('bet')
  if (purpose) await input('purpose').selectOption(purpose)
  await enter('procedure', procedure)
  if (integrate) await enter('integration', integrate)
  if (why) await enter('why', why)
  if (parent) await input('parent').selectOption(parent)
  for (const [k, items] of Object.entries({ feedback, needs, basis, steps })) await checkList(k, items)
  await submit()
  await see('Results Sheet')
  const id = hash('bet')
  const b = once(state(), id, 'bet')
  if (parent) assert.equal(b.forParentBet, parent)
  return id
}
async function checkCode(code, check) {
  const result = await verify({ 'unit.mjs': code }, "import * as u from './unit.mjs'\n" + check, {
    runtime: 'node',
  })
  assert.equal(result.status, 'passed', result.output)
  return result.output.trim()
}
async function decide({ source, observation, proof, returns = [], disposition = 'accept', actual }) {
  await tap('outcome')
  if (disposition === 'reverify') assert.equal(await input('candidate').inputValue(), source)
  else await enter('candidate', source)
  await enter('observation', observation)
  await enter('evidence', proof)
  await checkList('returns', returns)
  if (actual)
    for (const [k, str] of Object.entries(actual)) {
      await input(k).evaluate((el) => (el.closest('details').open = true))
      await enter(k, str)
    }
  await submit()
  const reject = disposition === 'reject'
  const pending = page.getByRole('button', { name: 'Judge check', exact: true })
  assert.ok(await pending.count())
  while (await pending.count()) {
    await pending.first().click()
    await input('verdict').selectOption(reject ? 'fail' : 'pass')
    await enter('reason', observation)
    await submit()
  }
  await tap('settle')
  const options = await input('disposition')
    .locator('option')
    .evaluateAll((ns) => ns.map((n) => n.value))
  if (reject) assert.ok(!options.includes('accept'))
  assert.ok(options.includes(disposition), await text('#panel'))
  await input('disposition').selectOption(disposition)
  await enter('reason', observation)
  if (!reject) await input('approved').check()
  await submit()
}
async function deliver(kind = 'part-accepted') {
  const b = hash('bet')
  await tap('return')
  assert.equal(await input('return').inputValue(), kind)
  await submit()
  return all(state(), 'return').find((r) => r.bet === b).id
}
const plus = 'export const increment = n => n + 1'
const display = 'export const display = (row, counts, key) => counts[key(row)] ?? 0'
const stable = 'export const key = drink => drink.id'
const rename = 'const tea={id:7,name:"Tea"}, chai={id:7,name:"Chai"}, coffee={id:8,name:"Coffee"};'
const both = 'Counts follow both drinks across reordering and renaming. One tap raises only the chosen count.'
async function direct() {
  await root('Tap counter', 'Track cup orders.', 'One tap adds one.', 'Increment from zero.')
  const first = await bet('Execute increment on zero and three.')
  const probe = 'console.log(u.increment(0),u.increment(3))'
  const firstProof = await checkCode(plus, probe)
  assert.equal(firstProof, '1 4')
  await decide({ source: plus, observation: 'Both inputs advanced by one.', proof: firstProof })
  const head = state().heads.root
  await tap('add-intent')
  await input('mode').selectOption('add')
  await enter('text', 'Reset returns any count to zero.')
  await enter('reason', 'Clear the orders between shifts.')
  await submit()
  const second = await bet('Increment twice, reset and tap once more.', {
    why: 'A new shift should start empty.',
  })
  assert.deepEqual(once(state(), second, 'bet').baseline, head)
  assert.equal(once(state(), second, 'bet').origin.priorBet, first)
  const source = plus + '\nexport const reset = n => 0'
  const proof = await checkCode(
    source,
    'const n=u.increment(u.increment(0));console.log(n,u.reset(n),u.increment(u.reset(n)))',
  )
  assert.equal(proof, '2 0 1')
  await decide({
    source,
    observation: 'Two taps produced two orders. Reset cleared both and the next tap made one.',
    proof,
  })
  await tab('time')
  assert.equal(summary(state()).improvements, 2)
  assert.equal(all(state(), 'idea').length, 1)
  assert.deepEqual(Object.keys(state().bindings), ['root'])
  await recordTrace('A')
}
async function spatial() {
  await root(
    'Drink register',
    'Count orders even when the menu changes.',
    both,
    'Combine identity, increment and display.',
  )
  const identity = await child(
    [
      'Identity',
      'Find the key for a drink.',
      'The key is stable across reorder and rename.',
      'Use the original row position.',
    ],
    { destination: true, admit: true },
  )
  await node('root')
  const labels = await child(
    [
      'Display',
      'Render counts for a row.',
      'Missing rows start at zero.',
      'Read the value at the drink key.',
    ],
    { admit: true },
  )
  await node('root')
  const counter = await child(['Increment', 'Add one to the total.', 'One becomes two.', 'Add one.'], {
    admit: true,
  })
  await node('root')
  const parent = await bet('Reorder Tea and Coffee, rename Tea and tap Chai.', { integrate: both })
  await node(identity)
  const procedure = 'Compare keys at row zero, after moving to row one, and after renaming Tea.'
  const probe = rename + 'console.log(u.key(tea,0),u.key(tea,1),u.key(chai,1))'
  const keys = [
    [
      'Use the original row position.',
      'export const key = (d,i) => i',
      '0 1 1',
      'Moving the drink changed its key.',
    ],
    [
      'Use the name of the drink.',
      'export const key = d => d.name',
      'Tea Tea Chai',
      'Renaming the drink changed its key.',
    ],
    ['Use the underlying drink identifier.', stable, '7 7 7', 'The same identifier survived both changes.'],
  ]
  let prior
  for (const [name, source, expected, observation] of keys) {
    if (prior) await idea(name)
    const attempt = await bet(procedure, { parent, why: prior ? replacement : null })
    if (prior) assert.equal(once(state(), attempt, 'bet').origin.priorBet, prior)
    prior = attempt
    const proof = await checkCode(source, probe)
    assert.equal(proof, expected)
    const reject = source !== stable
    await decide({ source, observation, proof, disposition: reject ? 'reject' : 'accept' })
    if (reject) assert.ok(!state().heads[identity])
  }
  const identityReturn = await deliver()
  await node(labels)
  await bet('Read the count for two different IDs.', { parent, needs: [key(state().heads[identity])] })
  const shown = await checkCode(
    display + '\n' + stable,
    rename + 'console.log(u.display(chai,{7:3},u.key),u.display(coffee,{7:3},u.key))',
  )
  assert.equal(shown, '3 0')
  await decide({
    source: display,
    observation: 'Chai has three orders and Coffee starts at zero.',
    proof: shown,
  })
  const displayReturn = await deliver()
  await node(counter)
  await bet('Increment one.', { parent })
  const result = await checkCode(plus, 'console.log(u.increment(1))')
  assert.equal(result, '2')
  await decide({ source: plus, observation: 'One order became two.', proof: result })
  const counterReturn = await deliver()
  assert.ok(!state().heads.root)
  await node('root')
  await tab('results')
  const source = [stable, display, plus].join('\n')
  const proof = await checkCode(
    source,
    rename +
      'const counts={[u.key(tea)]:3,[u.key(coffee)]:1};const show=()=>console.log(...[coffee,chai].map(d=>u.display(d,counts,u.key)));show();counts[u.key(chai)]=u.increment(counts[u.key(chai)]);show()',
  )
  assert.equal(proof, '1 3\n1 4')
  await decide({
    source,
    observation: 'Coffee had one, Chai had three. Tapping Chai changed only its count to four.',
    proof,
    returns: [identityReturn, displayReturn, counterReturn],
  })
  const s = state()
  assert.equal(summary(s).attempts, 1)
  assert.equal(summary(s, identity).attempts, 3)
  assert.equal(once(s, identityReturn, 'return').bet, prior)
  assert.ok(outcome(s, parent).usedReturns.includes(identityReturn))
  await see(prior)
  await tab('time')
  await recordTrace('B')
}
async function localDesign() {
  await root(
    'Evidence design',
    'Make count mismatches reproducible.',
    'Name the action and count for every step.',
    'Log the observed result.',
  )
  const study = await child(
    [
      'Evidence format',
      'Choose between screenshots and event rows.',
      'Include the action, previous count and result.',
      'Compare two records of a tap.',
    ],
    { study: true, trial: true, destination: true },
  )
  await bet('Compare an image of the final count with an event row.', { purpose: 'improvement' })
  const experiment = 'export const row=(action,before,after)=>[action,before,after].join(" | ")'
  const probe = 'console.log(u.row("tap",0,1))'
  const proof = await checkCode(experiment, probe)
  assert.equal(proof, 'tap | 0 | 1')
  await decide({
    source: experiment,
    observation: 'The image showed one. The row also gave the action and the previous count.',
    proof,
  })
  const returned = await deliver('evidence-accepted')
  await tab('space')
  await tap('retain', 'retained')
  await enter('reason', 'Keep the comparison available for future work.')
  await submit()
  await node('root')
  assert.equal(state().bindings[study].retention, 'retained')
  const specBefore = state().current[state().bindings.root.spec]
  assert.deepEqual(
    tree(state(), 'essential').map((x) => x.id),
    ['root'],
  )
  assert.equal(tree(state(), 'local').length, 2)
  await tab('controls')
  await tap('control', 'spec')
  await enter('content', 'For every tap, show action, previous count and resulting count.')
  await enter('reason', 'The comparison showed which user action caused the change.')
  await checkList('basis', [returned + '@1'])
  await submit()
  assert.equal(state().current[specBefore.id].rev, specBefore.rev + 1)
  const b = await bet('Read two tap events in sequence.', { basis: [returned + '@1'] })
  const code = [experiment, plus, 'export const record=(n)=>row("tap",n,increment(n))'].join('\n')
  const actual = await checkCode(code, 'console.log(u.record(0));console.log(u.record(1))')
  assert.equal(actual, 'tap | 0 | 1\ntap | 1 | 2')
  await decide({
    source: code,
    observation: 'Every tap has a distinct transition in order.',
    proof: actual,
    returns: [returned],
  })
  assert.deepEqual(outcome(state(), b).usedReturns, [returned])
  assert.equal(selection(state(), 'root').parts.length, 0)
  assert.equal(once(state(), b, 'bet').checks.length, 1)
  await tap('scope', 'essential')
  assert.equal(await q('.treeitem').count(), 1)
  await recordTrace('D')
}
async function correction() {
  await tap('projects')
  await tap('sample', 'correction')
  await form.waitFor({ state: 'hidden' })
  await tap('versions')
  await tap('checkpoint', '0')
  await see('Read-only history')
  const oldVersion = Number(hash('v'))
  const previousProject = hash('project')
  await tap('fork')
  await page.waitForFunction((id) => location.hash.indexOf(id) < 0, previousProject)
  assert.equal(state().version, oldVersion)
  const old = state()
  const head = (p) => get(old, old.heads[p]).content.text
  const oldOutput = head('app')
  const oldEvidence = await checkCode(
    oldOutput,
    rename + 'console.log(u.display(tea,{Tea:3},u.key),u.display(chai,{Tea:3},u.key))',
  )
  assert.equal(oldEvidence, '3 0')
  await tap('add-intent')
  await input('mode').selectOption('challenge')
  await input('subject').selectOption('app-out@1')
  await input('challenge').selectOption('key@1')
  await enter('text', 'Renaming Tea to Chai loses three orders. Orders should stay with the drink.')
  await see('After this change')
  await submit()
  const issue = all(state(), 'judgment').find((j) => j.kind === 'feedback')
  assert.deepEqual(summary(state()).stale.sort(), ['app', 'display', 'identity'])
  assert.deepEqual(summary(state()).applicable, ['increment'])
  await page.reload()
  await see('Renaming Tea to Chai loses three orders.')
  await tap('decision', issue.id)
  assert.equal(await input('source').inputValue(), 'key@1')
  await enter('reason', 'A mutable name cannot identify a drink after a rename.')
  await submit()
  const diagnosis = all(state(), 'judgment').find((j) => j.kind === 'decision')
  const basis = [key(diagnosis)],
    fix = { feedback: [issue.id], basis }
  await node('identity')
  await tap('add-intent')
  await input('mode').selectOption('edit')
  await input('criterion').selectOption('key')
  await enter('text', 'Use a persistent identifier through every name or position change.')
  await enter('reason', 'A name change must keep the same orders.')
  await checkList('basis', [key(issue), ...basis])
  await submit()
  assert.equal(state().current.key.rev, 2)
  await tab('space')
  const migration = await child(
    [
      'Migrate counts',
      'Read the previous count format.',
      'Tea with three orders maps to ID 7 with three orders.',
      'Use the old menu to recover IDs.',
    ],
    { destination: true, basis },
  )
  await node('identity')
  await idea('Read the stable drink ID after migrating old totals.', basis)
  await tap('compare')
  await see('Added')
  await tap('close')
  await node('app')
  const parent = await bet('Restore Tea and Coffee, swap the rows, rename Tea to Chai and tap it again.', {
    ...fix,
    why: 'Preserve orders on rename.',
    integrate: both,
    steps: ['implement@1', 'bundle@1'],
  })
  await node('identity')
  const repair = await bet('Migrate the saved counts. Compare keys before and after the name change.', {
    ...fix,
    parent,
    why: 'Use an identifier independent of the label.',
    integrate: 'The migrated counts and both new names share IDs.',
  })
  await node(migration)
  await bet('Convert Tea and Coffee.', { ...fix, parent: repair })
  const convert = 'export const migrate=(menu,counts)=>Object.fromEntries(menu.map(d=>[d.id,counts[d.name]]))'
  const probe = rename + 'const counts=u.migrate([tea,coffee],{Tea:3,Coffee:1});'
  const evidence = await checkCode(convert, probe + 'console.log(counts[7],counts[8])')
  assert.equal(evidence, '3 1')
  await decide({
    source: convert,
    observation: 'Both IDs received the correct saved totals.',
    proof: evidence,
  })
  const delivered = await deliver()
  await node('identity')
  await tab('results')
  const identitySource = convert + '\n' + stable
  const result = await checkCode(
    identitySource,
    probe + 'console.log(u.key(tea),u.key(chai),counts[u.key(chai)],counts[u.key(coffee)])',
  )
  assert.equal(result, '7 7 3 1')
  await decide({
    source: identitySource,
    observation: 'Tea and Chai use key 7. Both counts were preserved.',
    proof: result,
    returns: [delivered],
  })
  const identity = await deliver()
  assert.ok(summary(state()).stale.includes('display'))
  await node('display')
  await bet('Read rows using the stable identifier instead of name.', {
    ...fix,
    parent,
    why: 'Check compatibility with the new key.',
    purpose: 'reassessment',
    needs: ['key@2', key(state().heads.identity)],
  })
  const show = 'const show=()=>console.log(...[coffee,chai].map(d=>u.display(d,counts,u.key)));show();'
  const oldDisplay = head('display')
  const shown = await checkCode([identitySource, oldDisplay].join('\n'), probe + show)
  assert.equal(shown, '1 3')
  await decide({
    source: oldDisplay,
    observation: 'Unchanged display reads the renamed orders correctly.',
    proof: shown,
    disposition: 'reverify',
  })
  const labels = await deliver()
  await node('app')
  await tab('results')
  const source = [identitySource, oldDisplay, head('increment')].join('\n')
  const proof = await checkCode(
    source,
    probe + show + 'counts[u.key(chai)]=u.increment(counts[u.key(chai)]);show()',
  )
  assert.equal(proof, '1 3\n1 4')
  await decide({
    source,
    observation: 'Chai retained all three orders and advanced to four. Coffee stayed at one.',
    proof,
    returns: [identity, labels, 'increment-b1-return'],
    actual: {
      step0: 'Implement migration and identity.',
      step1: 'Read migrated counts and verify the new order.',
      extras: 'Regression for a renamed item.',
    },
  })
  await see('Plan deviations')
  await tab('intent')
  await tap('decision', issue.id)
  await input('disposition').selectOption('resolved')
  await input('resolution').selectOption(key(state().heads.app))
  await enter('reason', 'The integrated check now covers a rename before and after a new order.')
  await submit()
  const s = state()
  assert.deepEqual(summary(s).stale, [])
  assert.equal(summary(s).openFeedback, 0)
  assert.equal(summary(s).improvements, 2)
  assert.equal(summary(s, 'display').reassessments, 1)
  assert.deepEqual(s.heads.increment, old.heads.increment)
  assert.deepEqual(s.records['app-b1'], old.records['app-b1'])
  assert.deepEqual(outcome(s, 'app-b1'), outcome(old, 'app-b1'))
  assert.deepEqual(s.records.steps, old.records.steps)
  assert.equal(temporal(s, 'increment').attempts.length, 1)
  const changes = compareBets(s, 'app-b1', parent)
  assert.deepEqual(Object.fromEntries(changes.contributions.map((x) => [x.child, x.change])), {
    identity: 'changed',
    display: 'reverified',
    increment: 'reused',
    [migration]: 'added',
  })
  await tab('space')
  await tap('compare-bets')
  assert.match(await text('#bet-comparison'), /Reverified/)
  assert.match(await text('#bet-comparison'), /Reused/)
  await tap('close')
  await tap('result', 'app-b1')
  await tap('opened', 'app-b1')
  await see('Read-only history')
  await node('identity')
  assert.doesNotMatch(await text(), /Migrate counts/)
  await tap('now')
  await see('Migrate counts')
  await node('app')
  await recordTrace('C')
}
try {
  await open()
  for (const [id, walk] of Object.entries({ A: direct, B: spatial, C: correction, D: localDesign })) {
    if (process.argv[2] && !process.argv[2].includes(id)) continue
    await walk()
  }
} catch (error) {
  console.error(page.url(), (await text()).slice(-850))
  await page.screenshot({ path: '.local/workflows-failure.png' })
  throw error
} finally {
  await finish()
}
