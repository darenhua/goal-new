import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { Library } from '../local/store.mjs'
import { installDemo } from '../local/demo.mjs'
import { perform, readDraft, chatConfig } from '../local/handoff.mjs'
import { Author } from '../tools/author.mjs'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'intent-chat-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const store = new Library(dir)
  installDemo(store, 'journey-live', 'chat')
  return { dir, store, project: 'chat', port: 4567 }
}
test('chat status is bound to a project, omits raw artifacts and shows exact context to clarify', (t) => {
  const env = fixture(t)
  const { store, project } = env
  const status = perform(env, 'intent_status')
  assert.equal(status.version, 39)
  assert.equal(status.progress.improvements, 2)
  assert.equal(status.progress.reused[0].child, 'menu-child1')
  const report = perform(env, 'intent_review', { since: 23 })
  assert.deepEqual(
    report.reused.map((x) => x.producedBy),
    ['menu-bet1'],
  )
  assert.equal(report.assignments.tokens, 88516)
  assert.match(report.review, /tab=review&since=23/)
  assert.throws(() => perform(env, 'intent_review', { since: 40 }))
  assert.throws(() => perform(env, 'intent_review', { since: '20' }))
  assert.throws(() => perform(env, 'intent_review', { project: 'someone-else' }))
  assert.doesNotMatch(JSON.stringify(report), /publicData|node:assert|checkedFiles|strategy|readFiles/)
  assert.doesNotMatch(JSON.stringify(status), /import |node:assert|privateKey|counter\.mjs|publicData/)
  const child = perform(env, 'intent_status', { problem: 'menu-child0' })
  const pin = child.criteria[0].subject
  assert.equal(pin, 'menu-criterion0@2')
  const draft = perform(env, 'intent_clarify', {
    subject: pin,
    message: 'Use persistent keys',
    expectedVersion: 39,
  })
  assert.match(draft.review, /127\.0\.0\.1:4567\/#handoff=[a-f0-9]{64}$/)
  assert.equal(store.load(project).state.version, 39)
  assert.equal(readDraft(store, draft.digest).problem, 'menu-child0')
  const file = join(env.dir, 'handoffs', draft.digest + '.json')
  assert.equal(statSync(file).mode & 0o777, 0o600)
  const orig = readFileSync(file)
  writeFileSync(file, '{}')
  assert.throws(() => readDraft(store, draft.digest), /changed/)
  writeFileSync(file, orig)
  store.apply(project, {
    expectedVersion: 39,
    commandId: 'change',
    command: {
      op: 'review',
      kind: 'feedback',
      id: 'later',
      subject: { id: 'app', rev: 1 },
      text: 'Another request',
    },
  })
  assert.throws(() => readDraft(store, draft.digest), /changed/)
  assert.throws(() => perform(env, 'intent_status', { project: 'other' }))
  assert.throws(() => perform({ ...env, project: null }, 'intent_status'))
  assert.throws(() =>
    perform(env, 'intent_clarify', { expectedVersion: 40, subject: 'menu-criterion0@99', message: 'x' }),
  )
  assert.throws(() =>
    perform(env, 'intent_prepare_work', {
      expectedVersion: 40,
      mode: 'team',
      problem: 'app',
      bet: 'new-menu',
      instruction: 'x',
    }),
  )
})
test('project and bounded coding drafts stage no mutations, jobs, credentials or executable checks', (t) => {
  const env = fixture(t)
  const args = { title: 'Counter', criteria: ['Two clicks'], objective: 'Keep count', hypothesis: 'Add' }
  const result = perform({ ...env, project: null }, 'intent_draft', args)
  assert.equal(readDraft(env.store, result.digest).title, 'Counter')
  assert.equal(env.store.list().length, 1)
  assert.throws(() => perform(env, 'intent_draft', { ...args, source: 'a' }))
  assert.throws(() => perform(env, 'intent_draft', { ...args, title: 'x'.repeat(30000) }))
  const a = new Author('Example')
    .init('Counter', 'Count', 'Every tap', 'One number')
    .open('app', 'b', 'One', 'Tap')
  env.store.create({ trace: a.export(), projectId: 'other' })
  const scoped = { ...env, project: 'other' }
  const request = { expectedVersion: 2, mode: 'worker', problem: 'app', bet: 'b', instruction: 'Implement' }
  const handoff = perform(scoped, 'intent_prepare_work', request)
  assert.equal(readDraft(env.store, handoff.digest).mode, 'worker')
  const adaptive = perform(scoped, 'intent_prepare_work', { ...request, mode: 'adaptive' })
  assert.equal(readDraft(env.store, adaptive.digest).mode, 'adaptive')
  assert.deepEqual(env.store.runs('other'), [])
  for (const key of ['files', 'paths', 'check', 'approved', 'command', 'job', 'project', 'dir', 'args'])
    assert.throws(() => perform(scoped, 'intent_prepare_work', { ...request, [key]: 'extra' }))
})
test('the exported MCP configuration boots with newline framing, initialization, errors and scoped tools', (t) => {
  const { store, project, port } = fixture(t)
  const config = chatConfig(store, port, project).mcpServers['realizing-intent']
  const frames = [
    '{',
    ...[
      { method: 'initialize', id: 1, params: { protocolVersion: '2025-11-25' } },
      { method: 'notifications/initialized' },
      { method: 'tools/list', id: 2 },
      { method: 'tools/call', id: 3, params: { name: 'intent_status', arguments: {} } },
      { method: 'tools/call', id: 4, params: { name: 'settleBet', arguments: {} } },
    ].map((x) => JSON.stringify({ jsonrpc: '2.0', ...x })),
  ]
  const result = execFileSync(config.command, config.args, {
    input: frames.join('\n') + '\n',
    encoding: 'utf8',
    cwd: tmpdir(),
  })
    .trim()
    .split('\n')
    .map((x) => JSON.parse(x))
  assert.equal(result.length, 5)
  assert.equal(result[0].error.code, -32700)
  assert.equal(result[1].result.protocolVersion, '2025-11-25')
  assert.equal(result[2].result.tools.length, 5)
  assert.ok(result[2].result.tools.find((t) => t.name === 'intent_review').annotations.readOnlyHint)
  assert.equal(JSON.parse(result[3].result.content[0].text).project, project)
  assert.equal(result[4].result.isError, true)
})
