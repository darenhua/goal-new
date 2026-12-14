/** Load only the built-in synthetic examples, never run records from an
 * uploaded project. A copy's jobs are pinned to the original source hashes. */
import { readFileSync } from 'node:fs'
import { at, ensure, outcome, get } from '../lib/records.mjs'
import { answered } from '../lib/questions.mjs'
import { replay } from '../lib/core.mjs'
import { hash } from '../agents/run.mjs'
import { context, materialized } from '../agents/context.mjs'

const load = (name) => JSON.parse(readFileSync(new URL('../' + name + '.json', import.meta.url), 'utf8'))
export const demos = ['counter-live', 'practice-live', 'journey-live', 'clarify-live']

export function demonstration(demo) {
  ensure(demos.includes(demo), 'Choose a recorded example')
  const trace = load('examples/' + demo)
  const jobs = load('evidence/runs/' + demo)
  const state = replay(trace.commands)
  for (const job of jobs) {
    ensure(
      job.ended && job.format === 'intent-run/1' && hash(job.publicData) === job.contextHash,
      'Invalid demonstration context',
    )
    if (job.plan) continue
    if (job.question) {
      const reply = answered(state, job)
      ensure(
        job.status === 'question' &&
          !job.candidate &&
          reply &&
          hash(context(at(state, job.version), job.request).publicData) === job.contextHash &&
          jobs.some(
            (next) =>
              next.version > job.version &&
              next.request.bet === job.request.bet &&
              next.publicData.intent.some((x) => x.feedback.id === reply.id),
          ),
        'Cannot match the coordinator question to an answer and continuation',
      )
      continue
    }
    const source = outcome(state, job.request.bet)
    ensure(
      source?.source?.run === job.id && source.source.context === job.contextHash,
      'Cannot match the demonstration to an outcome',
    )
    const snapshot = get(state, source.candidate).content.snapshot
    const candidate = job.candidates.find((c) => c.turn === source.source.turn && c.snapshot === snapshot)
    ensure(
      candidate && hash(materialized(job, candidate)) === snapshot,
      'Run does not match the recorded source digest',
    )
  }
  return { trace, jobs }
}
export function installDemo(store, demo, projectId) {
  const { trace, jobs } = demonstration(demo)
  const doc = store.create({ trace, projectId })
  for (const job of jobs) store.saveRun(doc.id, job)
  return doc
}
