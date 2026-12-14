import { Author, R } from '../tools/author.mjs'
import { prepare, run, hash } from '../agents/run.mjs'
import { tokens } from '../agents/provider.mjs'
import { fileURLToPath } from 'node:url'
import { canonical, ensure } from '../lib/records.mjs'
import { assembleAlternative, header, switches } from '../agents/alternatives.mjs'

// This adapter receives only the public problem, submitted sources and earned
// replies. Ground truth and the seed are never part of an agent prompt.
export function filteredReply(raw) {
  const { confirmed, errors, group } = raw
  ensure(
    typeof confirmed === 'boolean' && Array.isArray(errors) && errors.every((v) => typeof v === 'string'),
    'Bad public reply',
  )
  return { confirmed, errors, group: group ?? null }
}
export function lesson(task, attempts, openNext = false, arm = 'team') {
  const team = arm === 'team'
  const alternate = arm === 'alternatives'
  const a = new Author(
    'veil · ' + task.resource,
    team
      ? 'Post-run reconstruction from submitted files, metered roles and permitted HTTP replies. Correction nodes describe how feedback can guide a follow-up. No automatic product acceptance.'
      : 'Direct Claude Code submissions and permitted replies reconstructed after the run. No team planning or diagnosis is implied.',
  )
  a.init(
    task.resource[0].toUpperCase() + task.resource.slice(1) + ' API',
    task.prompt,
    'The isolated HTTP reviewer confirms the complete behavior.',
    'Implement one Python handler that preserves interactions across requests.',
  )
  if (team) {
    a.design(
      'app',
      'Each ambiguous preference is an investigation. Its outcome may inform a later implementation.',
    )
    for (const choice of task.choices)
      a.part(
        'app',
        choice.id,
        choice.label,
        'Which interpretation of ' + choice.label + ' will the user prefer?',
        'An explicit reviewer response determines whether the submitted behavior matches.',
        'Compare the observed endpoint behavior with permitted feedback.',
        { use: 'evidence' },
      )
  }
  const notes = [],
    findings = []
  for (let i = 0; i < attempts.length + Number(openNext); i++) {
    const b = 'submit-' + (i + 1)
    a.open(
      'app',
      b,
      alternate && i
        ? 'The alternate readings of the disclosed choices repair the rejected handler.'
        : 'The service matches the requested contract and the reviewer’s choices.',
      'Submit the entire service under ' + task.protocol + '. Use only the first failing group disclosed.',
      {
        allowance: { work: task.caps.credits * task.rate, reviews: task.caps.reviews },
        feedback: [...notes],
        basis: findings.map((x) => R(x)),
        ...(i
          ? {
              prior: 'submit-' + i,
              why: 'Respond to the previous rejection while preserving other behavior.',
            }
          : {}),
      },
    )
    const turn = attempts[i]
    if (!turn) break
    const { source, roles } = turn
    const reply = filteredReply(turn.reply)
    const observed = reply.confirmed
      ? 'All HTTP choices confirmed.'
      : reply.errors.length
        ? 'Review ' +
          (i + 1) +
          ' disclosed a mismatch at ' +
          reply.errors.join(', ') +
          '. Other groups may still contain errors.'
        : 'Rejection without a named mismatch. The cause remains unknown.'
    const files = { 'service.py': source }
    a.observe(b, source, observed, {
      returns: [...findings],
      spent: { work: roles.reduce((a, x) => a + tokens(x), 0), reviews: 1 },
      candidate: { content: { text: canonical({ format: 'source/1', files }), snapshot: hash(files) } },
      evidence: [
        {
          id: b + '-e',
          description: 'Permitted HTTP reply and recorded role costs',
          content: {
            text: JSON.stringify(
              { reply, roles, ...(alternate ? { alternatives: turn.alternatives } : {}) },
              null,
              2,
            ),
          },
        },
      ],
    })
    if (reply.confirmed) {
      a.mark(
        'HTTP confirmation',
        'The grader confirmed the handler. A human can still inspect and judge the result.',
        'app',
        b,
      )
      break
    }
    a.judge(b, 'fail', observed).finish(b, 'reject', 'Recorded external rejection.')
    a.mark('Submission ' + (i + 1) + ' rejected', observed, 'app', b)
    if (alternate) {
      const note = b + '-reply'
      a.note(note, R(b), observed)
      notes.push(note)
    }
    if (!team) continue
    for (const code of new Set(reply.errors)) {
      const choice = task.choices.find((c) => c.id === code)
      if (!choice) continue
      const note = b + '-' + code,
        diagnosis = note + '-diagnosis',
        probe = note + '-probe',
        label = choice.label
      const repeated = notes.some((id) => id.endsWith('-' + code))
      const suggestion = repeated
        ? 'The behavior failed again. Investigate the implementation and the attempted fix.'
        : 'Check both the implementation and the interpretation. Preserve unrelated behavior.'
      a.note(note, a.s.current[code], 'Reviewer reported a mismatch for ' + label + ' on ' + b + '.')
        .diagnose(
          diagnosis,
          note,
          a.s.current[code + '-criterion'],
          'The submitted behavior failed its visible check. The cause is unresolved.',
        )
        .open(
          code,
          probe,
          'The reviewer identified this behavior.',
          'Inspect the permitted group response.',
          { purpose: 'investigation', feedback: [note], basis: [R(diagnosis)] },
        )
        .observe(probe, null, observed, {
          evidence: [b + '-e'],
          reuseReason: 'The parent received this precise reviewer reply.',
        })
        .judge(probe, 'pass', 'The reviewer named ' + code + ' in this response.')
        .finish(
          probe,
          'complete-investigation',
          'The named mismatch is an observation, even though the candidate failed.',
        )
        .deliver(probe, 'evidence', 'finding')
        .change(
          code,
          'formulation',
          { objective: 'The submitted ' + label + ' behavior failed on ' + b + '. ' + suggestion },
          'Refine the next experiment after disclosure',
          [R(diagnosis), R(probe + '-return')],
        )
      notes.push(note)
      findings.push(probe + '-return')
      a.mark(
        'Correction at ' + code,
        i + 1 < attempts.length
          ? 'The next submission can use this observation. Inspect both files to check what changed.'
          : 'The run ended here. This observation is available to a future attempt.',
        code,
        probe,
      )
    }
  }
  return { a, findings }
}

export function assignment({ task, seconds, remainingTokens, attempts, policy = 'team' }) {
  const { a, findings } = lesson(task, attempts, true)
  const files = attempts.length ? { 'service.py': attempts.at(-1).source } : {}
  const bet = 'submit-' + (attempts.length + 1)
  const codes = attempts.at(-1)?.reply.errors ?? []
  const repeat = codes.some((c) => attempts.slice(0, -1).some((t) => t.reply.errors.includes(c)))
  const repair =
    !codes.length || repeat
      ? 'Inspect implementation errors. Use only the feedback available and preserve previously working behavior.'
      : 'Correct the named mismatches. Check for implementation errors or try the other reasonable interpretation. Preserve the other behavior.'
  const request = {
    problem: 'app',
    bet,
    client: 'claude',
    reviewClient: 'claude',
    model: 'haiku',
    mode: 'team',
    instruction:
      'Write a complete, executable service.py. Python -BS, no server loop or external dependencies. ' +
      (attempts.length ? repair : 'Choose reasonable readings. Do not ask questions.') +
      ' The reviewer protocol is ' +
      task.protocol +
      '. There are ' +
      (task.caps.reviews - attempts.length) +
      ' HTTP reviews left. ' +
      task.choices.map((x) => x.id + ' = ' + x.label).join(', '),
    turns: attempts.length ? 1 : 5,
    seconds,
    tokenCap: remainingTokens,
    cost: 0.4,
    paths: ['service.py'],
    files,
    returns: findings,
  }
  if (policy === 'alternatives') {
    request.mode = 'worker'
    request.turns = 1
    const mapping = header(switches(task.choices)).trim()
    request.instruction = attempts.length
      ? 'Apply the other prewritten interpretation only for disclosed choices. Keep the entire worker implementation unchanged. No new model call.'
      : 'Write a complete, concise Python 3.12 standard-library service.py implementing the public contract. There are exactly two plausible readings for each publicly named ambiguity. Infer both yourself. For each choice, implement BOTH behaviors behind the corresponding Boolean. False selects your best interpretation, True selects your other interpretation. The controller will prepend this one line before executing your file: ' +
        mapping +
        '. Use the dictionary as a read-only global named INTENT_ALT. Reference every key in the appropriate code path. Do not define, modify or shadow it. No future imports, tests, example calls, server loop or other output. Briefly explain the two interpretations per key in your summary. Public choices: ' +
        task.choices.map((x) => x.id + ' = ' + x.label).join(', ') +
        '.'
  } else ensure(policy === 'team', 'Unknown controller policy')
  return prepare(a.s, request, 'veil-' + bet)
}
export function reportJob(job) {
  // Recovery records never contain prompts, authentication state or reasoning.
  return {
    status: job.status,
    source: job.candidate?.files['service.py'] ?? null,
    error: job.error,
    usage: job.usage,
    contextHash: job.contextHash,
    roles: job.turns.map(({ role, client, model, promptHash, usage, usd, answer, failed }) => ({
      role,
      client,
      model,
      promptHash,
      usage,
      usd,
      failed: !!failed,
      recommendation: answer?.verdict,
    })),
    candidates: job.candidates.map((c) => ({
      turn: c.turn,
      snapshot: c.snapshot,
      source: c.files['service.py'],
      review: c.review?.verdict,
    })),
  }
}
export async function draft(input, opts = {}) {
  const job = assignment(input)
  if (input.policy === 'alternatives') {
    if (!input.attempts.length) await run(job, opts)
    const result = reportJob(job)
    if (!input.attempts.length && !result.source) return result
    const { source, body, flags, changed } = assembleAlternative(
      input.task.choices,
      input.attempts,
      result.source,
    )
    return {
      ...result,
      status: 'assembled',
      source,
      alternatives: { flags, changed, bodyHash: hash(body), summary: job.candidate?.summary ?? null },
    }
  }
  await run(job, opts)
  return reportJob(job)
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const abort = new AbortController()
  process.once('SIGINT', () => abort.abort())
  process.once('SIGTERM', () => abort.abort())
  let input = ''
  for await (const chunk of process.stdin) input += chunk
  const x = JSON.parse(input)
  const result = x.readOnly
    ? lesson(x.task, x.attempts, false, x.arm).a.export()
    : x.audit
      ? reportJob(assignment(x))
      : await draft(x, {
          signal: abort.signal,
          notify: (job) => {
            const { usage, roles, contextHash } = reportJob(job)
            process.stderr.write(JSON.stringify({ usage, roles, contextHash }) + '\n')
          },
        })
  process.stdout.write(JSON.stringify(result))
}
