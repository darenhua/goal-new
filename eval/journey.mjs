/** Explicit live witness. This runs the public project API on a synthetic task
 * in a separate store. The scripted operator is part of this fixture only.
 * Rerunning resumes recorded jobs. No account is touched without --live. */
import assert from 'node:assert/strict'
import { once as listen } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { makeServer } from '../local/server.mjs'
import { Author, R } from '../tools/author.mjs'
import { assemble, sourceFiles } from '../agents/context.mjs'
import { design } from '../agents/plan.mjs'
import { outcome, get, once } from '../lib/records.mjs'
import { summary, compareBets } from '../lib/views.mjs'
import { replay, trace } from '../lib/core.mjs'
import { work } from '../lib/work.mjs'
import { verify } from '../agents/run.mjs'
const live = process.argv.includes('--live')
const phase = process.argv[2]
const dir = resolve('.local/journey')
mkdirSync(dir, { recursive: true, mode: 0o700 })
const server = makeServer({ dir, agents: live })
server.listen(0, '127.0.0.1')
await listen(server, 'listening')
const base = 'http://127.0.0.1:' + server.address().port
const key = (await (await fetch(base)).text()).match(/intent-session" content="([a-f0-9]+)"/)[1]
const path = '/api/projects/shift'
const api = async (suffix, data, route = path) => {
  const res = await fetch(base + route + suffix, {
    method: data ? 'POST' : 'GET',
    headers: { origin: base, 'content-type': 'application/json', 'x-intent-session': key },
    body: data ? JSON.stringify(data) : undefined,
  })
  const value = await res.json()
  if (!res.ok) throw new Error(JSON.stringify(value))
  return value
}
const sample = new Author(
  'Live coding · two shifts',
  'An example operator uses a real planner, two workers in parallel and an independent reviewer. Scripted judgments here are for this demonstration only. A change to identity leaves increment intact.',
)
const initial = sample.init(
  'Count drink orders',
  'Count each order exactly once under a drink key. Totals should be independent of event order.',
  'Three orders of one drink and one of another produce the same two totals in either sequence.',
  'For each event compute a key, then increment the associated count.',
)
async function waitFor(id) {
  for (let n = 0; n < 360; n++) {
    const [job] = await api('/runs/' + id)
    if (job.ended) {
      console.log(
        job.id,
        job.status,
        job.usage.tokens,
        job.candidate?.verification?.status,
        job.review?.verdict ?? '',
        job.error ?? '',
      )
      assert.equal(job.status, 'ready', job.error)
      return job
    }
    await delay(500)
  }
  throw new Error('Run did not terminate')
}
async function single(request, runId) {
  if (!(await api('/runs')).some((j) => j.id === runId)) {
    assert(live, 'Explicit --live required for a provider call')
    const ctx = await api('/preview', { request })
    await api('/runs', { runId, approved: true, request, expectedVersion: ctx.version })
  }
  return waitFor(runId)
}
const config = { client: 'claude', reviewClient: 'codex', seconds: 160, cost: 0.4 }
const plan = () =>
  single(
    {
      ...config,
      mode: 'plan',
      turns: 2,
      problem: 'app',
      instruction:
        'Design a very small JavaScript ES modules exercise. Return exactly two independent required parts, in this order. First, identity.mjs exports key(drink) returning the name string on the current fixed menu. Second, increment.mjs exports add(n) returning n+1, without any knowledge of drink identity. The parent counter.mjs exports count(events) returning a new Map from key to total. Include the two parts and a final integration in three short plan steps. No extra functionality. Keep each title at most three words.',
    },
    'menu-planning',
  )

async function witness() {
  const { projects } = await api('', null, '/api/projects')
  if (!projects.length) await api('', { projectId: 'shift', trace: initial.export() }, '/api/projects')
  const planning = await plan()
  if (phase === 'plan') {
    console.log(planning.plan)
    return
  }
  await exercise(planning)
}
try {
  await witness()
} finally {
  server.stopJobs()
  server.close()
}

async function authored(edit) {
  const { state } = await api('')
  const a = new Author()
  a.s = state
  edit(a)
  const commands = trace(a.s).slice(state.version)
  if (commands.length) await api('/apply', { commands, expectedVersion: state.version })
}
async function dispatchBlock(name, requests) {
  const old = (await api('/runs')).filter((j) => j.block?.id === name)
  if (!old.length) {
    assert(live, 'Explicit --live required for a work block')
    const { state } = await api('')
    const spec = { blockId: name, expectedVersion: state.version, seconds: 160, slots: 2, requests }
    const preview = await api('/plan-block', spec)
    assert.equal(preview.jobs.length, requests.length)
    await api('/block', { ...spec, approved: true })
  } else assert.equal(old.length, requests.length)
  return Promise.all(requests.map((_, i) => waitFor(name + '-r' + (i + 1))))
}
async function exampleVerdict(job) {
  const bet = job.request.bet
  const c = job.candidate
  const { state } = await api('')
  if (state.settlements[bet]) return
  assert.equal(c.verification.status, 'passed', c.verification.output)
  assert.equal(c.checkedFiles, c.snapshot)
  if (job.request.mode === 'team') assert.equal(c.review?.verdict, 'pass', c.review?.reason)
  if (!outcome(state, bet))
    await api('/runs/' + job.id + '/record', {
      expectedVersion: state.version,
      snapshot: c.snapshot,
      turn: c.turn,
    })
  await authored((a) => {
    const subject = once(a.s, bet, 'bet')
    a.judge(
      bet,
      'pass',
      'Example operator · verified the isolated observation for this source. ' + c.verification.output.trim(),
    )
    a.finish(
      bet,
      'accept',
      'Scripted operator in this demonstration. The exact candidate passed the assigned checks.',
    )
    if (subject.problem.id !== 'app') a.deliver(bet)
  })
}

async function exercise(planning) {
  assert(['parts', 'first', 'repair', 'demo'].includes(phase), 'Choose plan, parts, first, repair or demo')
  const menu = 'Each event is {drink:{id:number,name:string}}. The menu is Tea (7) and Coffee (8). '
  const { plan } = planning
  assert.equal(plan.parts.length, 2)
  assert(plan.parts.every((p) => p.use === 'part'))
  const identity = 'menu-child0',
    increment = 'menu-child1'
  const body = `import assert from 'node:assert/strict'
`
  const methods = [
    'Pass the two fixed drink objects to key and compare with their exact menu names.',
    'Test zero and positive counts and inspect that the function adds one without drink state.',
  ]
  let { state } = await api('')
  if (!state.bindings[identity]) {
    const planForm = {
      prefix: 'menu',
      hypothesis: plan.hypothesis,
      procedure:
        menu + 'Count three Tea orders and one Coffee in both directions. Verify a fresh Map each time.',
      parts: plan.parts.map((p, i) => ({ ...p, method: methods[i] })),
      integration:
        'The counter imports both exact modules, producing the same Tea and Coffee totals for both event orders.',
      steps: plan.steps,
      reason:
        'Example operator · use separate modules so a later change of identity can preserve arithmetic.',
    }
    const result = design(state, planning, planForm)
    await api('/apply', { expectedVersion: state.version, commands: result.commands })
  }
  const tasks = [
    {
      instruction:
        menu +
        'Write only identity.mjs exporting key(drink) using drink.name. No networking, dependencies or tests.',
      paths: ['identity.mjs'],
      check:
        body +
        `import {key} from './identity.mjs'
for(const drink of [{id:7,name:'Tea'},{id:8,name:'Coffee'}]){
  assert.equal(key(drink),drink.name)
  console.log(drink.name,key(drink))
}`,
    },
    {
      instruction:
        'Write only increment.mjs exporting the pure addition function add(n) for numbers. No dependencies or tests.',
      paths: ['increment.mjs'],
      check:
        body +
        `import {add} from './increment.mjs'
import {readFileSync} from 'node:fs'
assert.doesNotMatch(readFileSync('increment.mjs','utf8'),/identity|drink/i)
for(const x of [0,1,3,99]) {
  assert.equal(add(x),x+1)
  console.log(x,add(x))
}`,
    },
  ]
  const jobs = await dispatchBlock(
    'modules',
    tasks.map((x, i) => ({
      ...config,
      ...x,
      mode: 'worker',
      problem: i ? increment : identity,
      bet: 'menu-bet' + i,
      turns: 1,
      runtime: 'node',
      returns: [],
    })),
  )
  if (phase === 'parts') return
  for (const job of jobs) await exampleVerdict(job)
  const parent = (second) =>
    body +
    `import {count} from './counter.mjs'
import {readFileSync} from 'node:fs'
const text=readFileSync('counter.mjs','utf8')
assert.match(text,/identity\\.mjs/)
assert.match(text,/increment\\.mjs/)
const tea={drink:{id:7,name:'Tea'}}
const coffee={drink:{id:8,name:'Coffee'}}
const rows=[tea,tea,coffee,${second ? "{drink:{id:7,name:'Chai'}}" : 'tea'}]
const expected=new Map([[${second ? 7 : "'Tea'"},3],[${second ? 8 : "'Coffee'"},1]])
for(const events of [rows,[...rows].reverse()${second ? ', [coffee,rows[0],rows[1],rows[3]]' : ''}]){
  const old=JSON.stringify(events)
  const totals=count(events)
  assert.deepEqual(totals,expected)
  assert.notEqual(totals,count(events))
  assert.equal(JSON.stringify(events),old)
  console.log(JSON.stringify([...totals]))
}
assert.deepEqual(count([]),new Map())
`
  async function integrate(second) {
    const runId = second ? 'new-identity-integration' : 'fixed-menu-integration'
    const { state } = await api('')
    if ((await api('/runs')).some((j) => j.id === runId)) return waitFor(runId)
    const row = work(state).available.find((r) => r.problem === 'app')
    assert.equal(row.returns.length, 2)
    const request = {
      ...config,
      problem: 'app',
      bet: row.bet,
      mode: 'team',
      turns: 3,
      runtime: 'node',
      instruction:
        menu +
        'Write counter.mjs. Import both supplied functions key and add. Export count(events) producing a fresh Map from key(event.drink) to its total number of orders. No dependencies. Handle empty input. ' +
        (second
          ? 'Drink 7 can be renamed Chai. Use the updated identity implementation and preserve compatible behavior. Return the complete module even when it needs no edits.'
          : 'The fixed menu uses names as keys.'),
      check: parent(second),
      paths: ['counter.mjs'],
      returns: row.returns,
      includeParts: true,
      files: second ? sourceFiles(get(state, state.heads.app).content) : {},
    }
    return single(assemble(state, request), runId)
  }
  const first = await integrate(false)
  if (phase === 'first') return
  await exampleVerdict(first)
  await correct({ body, identity, increment, integrate })
}

async function correct({ body, identity, increment, integrate }) {
  const ids = { feedback: 'rename', diagnosis: 'why-name' }
  const basis = [R(ids.feedback), R(ids.diagnosis)]
  const f = { feedback: [ids.feedback], basis: [R(ids.diagnosis)] }
  let { state } = await api('')
  if (!state.records[ids.feedback]) {
    const old = get(state, state.heads.app)
    const counterexample = await verify(
      sourceFiles(old.content),
      `import {count} from './counter.mjs'
const events=['Tea','Tea','Chai'].map(name=>({drink:{name,id:7}}))
console.log(JSON.stringify([...count(events)]))
`,
      { runtime: 'node' },
    )
    assert.deepEqual(JSON.parse(counterexample.output), [
      ['Tea', 2],
      ['Chai', 1],
    ])
    await authored((a) => {
      const criterion = R('menu-criterion0')
      a.note(
        ids.feedback,
        criterion,
        'I renamed drink 7 from Tea to Chai. The old counter split three orders into ' +
          counterexample.output.trim() +
          '. Keep all three with drink 7, including when another drink shares its name.',
        criterion,
      )
        .diagnose(
          ids.diagnosis,
          ids.feedback,
          criterion,
          'The mutable name is being used as the identity. Addition has no dependency on identity.',
        )
        .change(
          identity,
          'formulation',
          {
            objective: 'Identify a drink by its stable numeric ID across renames and reordering.',
            criteria: [
              {
                id: criterion.id,
                text: 'key(drink) returns its numeric id. A rename preserves the key and shared names do not alias.',
              },
            ],
          },
          'Specify a stable numeric identity.',
          basis,
        )
        .change(
          'app',
          'anchor',
          {
            expected: R('menu-slot0'),
            text: 'Use the stable identity module that maps a drink to its numeric id.',
          },
          'Update the destination for the revised module.',
          basis,
        )
        .idea(
          identity,
          'stable-key',
          'Use drink.id without consulting the display name.',
          true,
          [],
          [],
          basis,
        )
        .open(
          'app',
          'new-menu',
          'The integrated count uses the ID across renames.',
          'Count orders in both directions and also with Coffee first, as the reviewer suggested. Tea becomes Chai before its third order. Confirm totals by ID.',
          { prior: 'menu-parent-bet', why: 'Preserve counts across a rename.', ...f },
        )
        .open(
          identity,
          'renamed-key',
          'Key 7 remains 7 after a rename and key 8 stays distinct.',
          'Compare before and after, then check a second drink with the same name.',
          {
            prior: 'menu-bet0',
            why: 'Use the ID instead of a mutable label.',
            forParentBet: 'new-menu',
            ...f,
          },
        )
    })
    state = (await api('')).state
    assert.deepEqual(summary(state).applicable, [increment])
  }
  const job = await single(
    {
      ...config,
      mode: 'worker',
      turns: 1,
      problem: identity,
      bet: 'renamed-key',
      runtime: 'node',
      instruction:
        'Apply the revised identity criterion to identity.mjs. Preserve key(drink) as the only named export.',
      paths: ['identity.mjs'],
      files: sourceFiles(get(state, once(state, 'renamed-key').baseline).content),
      check:
        body +
        `import {key} from './identity.mjs'
assert.equal(key({id:7,name:'Tea'}),7)
assert.equal(key({id:7,name:'Chai'}),7)
assert.equal(key({id:8,name:'Chai'}),8)
console.log('Tea → Chai kept 7. Other Chai stayed 8.')`,
    },
    'key-repair',
  )
  if (phase === 'repair') return
  await exampleVerdict(job)
  const second = await integrate(true)
  await exampleVerdict(second)
  await authored((a) => {
    if (!a.s.records['rename-resolved'])
      a.resolve(
        'rename',
        ['renamed-key', 'new-menu'],
        'Example operator · the integrated Map returned 7 → 3 and 8 → 1 for both event orders after Tea became Chai.',
      )
  })
  state = (await api('')).state
  const diff = compareBets(state, 'menu-parent-bet', 'new-menu')
  assert.deepEqual(
    diff.contributions.map((k) => k.change),
    ['changed', 'reused'],
  )
  assert.equal(summary(state).improvements, 2)
  assert.equal(summary(state).openFeedback, 0)
  const a = new Author(initial.name, initial.description)
  a.s = state
  const checkpoints = [
    [
      'menu-bet1',
      'Two assignments',
      'The planner proposed two required modules. The operator supplied menu examples and opened linked Bets.',
      'app',
      'menu-parent-bet',
    ],
    [
      'menu-bet1-return',
      'Both parts returned',
      'The isolated checks passed. The parent still has no acceptance.',
      'app',
      'menu-parent-bet',
    ],
    [
      'menu-parent-bet',
      'Fixed names',
      'Three Tea orders and one Coffee. The integrated candidate passed its own check and a fresh Codex review.',
      'app',
      'menu-parent-bet',
      'settleBet',
    ],
    [
      'renamed-key',
      'A deeper requirement',
      'Tea became Chai. The name-based identity and parent need new proof. Increment still applies.',
      identity,
      'renamed-key',
    ],
    [
      'renamed-key-return',
      'One new module',
      'A worker changed identity alone. The revised module and original increment Return now await integration.',
      identity,
      'renamed-key',
    ],
    [
      'rename-resolved',
      'Second integration',
      'The counter kept all three orders for drink 7. Compare the contributions to find the unchanged increment.',
      'app',
      'new-menu',
    ],
  ]
  a.marks = checkpoints.map(([id, title, note, problem, bet, op]) => ({
    title,
    note,
    problem,
    bet,
    version: state.receipts.find((r) =>
      op ? r.command.op === op && r.command.bet === id : r.command.id === id,
    ).version,
  }))
  const doc = a.export()
  assert.deepEqual(replay(doc.commands), state)
  const logfile = dir + '/complete.json'
  writeFileSync(logfile, JSON.stringify(doc, null, 2) + '\n')
  console.log('Two approved demonstration iterations and one exact reuse', logfile)
}
