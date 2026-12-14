/** Check the archived public prompt inputs without ever entering a model call.
 * stdin contains only public tasks, submitted files and public feedback, plus
 * the controller's recorded candidate and accounting events. */
import assert from 'node:assert/strict'
let raw = ''
for await (const chunk of process.stdin) raw += chunk
const { archive, task, groups } = JSON.parse(raw)
assert.ok(['frozen', 'alternatives'].includes(archive))
const { assignment } = await import('../evidence/' + archive + '/eval/episode.mjs')
const { prompt, hash } = await import('../evidence/' + archive + '/agents/run.mjs')
const attempts = [],
  policy = archive === 'frozen' ? 'team' : 'alternatives',
  checks = []
let remainingTokens = task.caps.credits * task.rate
for (const { contextHash, candidates, roles, source, reply } of groups) {
  const job = assignment({ task, attempts, policy, seconds: task.caps.seconds - 1, remainingTokens })
  // Elapsed seconds and remaining tokens gate execution. Verify that varying
  // both does not change the public data or the hash used in this replay.
  const limited = assignment({ task, attempts, policy, seconds: 5, remainingTokens: 1 })
  assert.equal(job.contextHash, limited.contextHash)
  assert.equal(job.contextHash, contextHash, 'The public context differs from the archived assignment')
  for (const c of candidates)
    assert.equal(c.snapshot, hash({ 'service.py': c.source }), 'Staged source mismatch')
  const turns = []
  for (const [i, t] of roles.entries()) {
    const data = job.publicData
    const role = t.role
    assert.match(t.promptHash, /^sha256:[0-9a-f]{64}$/)
    let content
    if (role === 'coordinator') content = data
    else if (role === 'worker' && i === 0) content = { ...data, priorCandidate: null, repair: null }
    else if (role === 'reviewer') {
      const c = candidates.find((c) => c.turn === i)
      assert.ok(c, 'The draft entering review is missing')
      content = {
        ...data,
        candidate: {
          files: { 'service.py': c.source },
          snapshot: c.snapshot,
          turn: c.turn,
          verification: null,
        },
      }
    } else assert.equal(role, 'worker')
    if (content)
      assert.equal(
        hash(prompt(role, content)),
        t.promptHash,
        'Unexpected ' + role + ' prompt at turn ' + (i + 1),
      )
    turns.push({ role, matched: Boolean(content) })
  }
  checks.push({ contextHash, turns })
  if (source != null) {
    const usage = roles.map(({ role, model, client, usage, usd }) => ({ role, model, client, usage, usd }))
    remainingTokens -= usage.reduce((n, r) => n + Object.values(r.usage).reduce((n, x) => n + x, 0), 0)
    attempts.push({ source, reply, roles: usage })
  }
}
process.stdout.write(JSON.stringify(checks))
