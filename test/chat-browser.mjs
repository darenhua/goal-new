import assert from 'node:assert/strict'
import { Library } from '../local/store.mjs'
import { perform } from '../local/handoff.mjs'
import { start } from './harness.mjs'
import { installDemo } from '../local/demo.mjs'
import { Author } from '../tools/author.mjs'
import { feedback } from '../lib/views.mjs'
let dispatches = 0
const { page, dir, base, tap, see, open, input, submit, enter, finish, text } = await start({
  provider: async () => {
    dispatches++
    throw new Error('No calls authorized')
  },
})
const store = new Library(dir)
const client = { store, project: 'demo', port: Number(new URL(base).port) }
const launch = async (request) => {
  await page.goto('about:blank')
  await open(request.review)
  await see('Original handoff')
}
try {
  installDemo(store, 'journey-live', 'demo')
  const draft = perform(client, 'intent_draft', {
    title: 'From a private chat',
    objective: 'Record orders',
    criteria: ['Preserve identity', 'Update counts'],
    hypothesis: 'Use persistent keys',
  })
  await launch(draft)
  assert.equal(await input('title').inputValue(), 'From a private chat')
  assert.equal(store.list().length, 1)
  await enter('title', 'Selected conversation')
  await submit()
  await see('Selected conversation')
  assert.equal(store.list().length, 2)
  await tap('chat')
  await see('realizing-intent')
  await tap('close')
  const correction = perform(client, 'intent_clarify', {
    expectedVersion: 39,
    subject: 'menu-criterion0@2',
    message: 'IDs must also survive a menu export.',
  })
  await launch(correction)
  assert.equal(await input('mode').inputValue(), 'note')
  assert.equal(await input('subject').inputValue(), 'menu-criterion0@2')
  assert.equal(await input('text').inputValue(), 'IDs must also survive a menu export.')
  assert.equal(store.load('demo').state.version, 39)
  await submit()
  await see('IDs must also survive')
  assert.equal(store.load('demo').state.version, 40)
  assert.equal(feedback(store.load('demo').state).find((x) => x.open).problem, 'menu-child0')
  const a = new Author('Project').init('Test', 'Count', 'Every tap', 'Add one').open('app', 'b', 'One', 'Tap')
  store.create({ projectId: 'blank', trace: a.export() })
  const ready = perform({ ...client, project: 'blank' }, 'intent_prepare_work', {
    expectedVersion: 2,
    problem: 'app',
    bet: 'b',
    mode: 'worker',
    instruction: 'Code my selected task.',
  })
  await launch(ready)
  assert.equal(await input('instruction').inputValue(), 'Code my selected task.')
  await submit('Review before dispatch')
  assert.equal(await input('approved').isChecked(), false)
  assert.match(await text('#panel'), /Code my selected task/)
  assert.equal(store.runs('blank').length, 0)
  assert.equal(dispatches, 0)
  console.log(
    'Private chat drafts, review of one exact deep criterion, project setup and unapproved assignment passed',
  )
} finally {
  await finish()
}
