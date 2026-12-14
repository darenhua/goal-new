/** A public, bounded end-to-end exercise of the normal coding path. */
import { writeFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { Author } from '../tools/author.mjs'
import { prepare, run } from '../agents/run.mjs'
import { proposal } from '../agents/context.mjs'

if (!process.argv.includes('--live'))
  throw new Error('Use --live to authorize local client calls for this test')
const a = new Author(
  'Live coding · counter',
  'A model-written Python candidate, isolated checks and an independent reviewer turn. Human acceptance remains open.',
)
a.init(
  'Counter implementation',
  'Make a counter keep orders attached to a drink through reordering and renaming.',
  'After the swap and rename, Chai has 3 and Coffee has 1.',
  'Use a store keyed by stable IDs.',
).open(
  'app',
  'counter-b1',
  'Order counts follow drink IDs.',
  'Place four orders, swap rows and rename Tea to Chai. Check both counts.',
)
const request = {
  problem: 'app',
  bet: 'counter-b1',
  mode: 'team',
  client: 'claude',
  reviewClient: 'codex',
  turns: 3,
  seconds: 140,
  cost: 0.4,
  instruction:
    'Implement a tiny Python class Counter(drinks) for a list of (integer id, name) pairs. Provide order(id), swap(i,j) by row indices, rename(id,name), and rows() returning a list of (name,count) tuples. Python standard library only.',
  paths: ['counter.py'],
  check:
    "from counter import Counter\nc=Counter([(7,'Tea'),(8,'Coffee')])\nfor i in [7,7,7,8]: c.order(i)\nassert c.rows()==[('Tea',3),('Coffee',1)]\nc.swap(0,1)\nc.rename(7,'Chai')\nprint(c.rows())\nassert c.rows()==[('Coffee',1),('Chai',3)]\nc.order(7)\nassert c.rows()==[('Coffee',1),('Chai',4)]\nprint(c.rows())",
}
const job = prepare(a.s, request, 'live-counter')
mkdirSync('.local', { recursive: true, mode: 0o700 })
const out = mkdtempSync('.local/counter-')
console.log('Recording to', out)
const file = out + '/run.json'
await run(job, {
  notify: (job) => {
    writeFileSync(file, JSON.stringify(job, null, 2))
    console.log(job.events.at(-1)?.note)
  },
})
console.log(job.status, job.usage, job.candidate?.verification, job.review?.verdict)
if (job.candidate) {
  a.send(proposal(job))
  a.mark(
    'Inspect the worker and reviewer',
    'The outcome is recorded. Judge the evidence before deciding whether to accept.',
    'app',
    'counter-b1',
  )
  writeFileSync(out + '/counter-live.json', JSON.stringify(a.export(), null, 2) + '\n')
}
if (job.status !== 'ready' || job.candidate?.verification?.status !== 'passed') process.exitCode = 1
