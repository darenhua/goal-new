import { ensure, id, fields, list, equal, unique } from '../lib/records.mjs'
import { work } from '../lib/work.mjs'
import { settings, drift, codingModes } from '../agents/context.mjs'
import { prepare, run } from '../agents/run.mjs'

/** Immediate, time-bounded groups. All work is admitted before launching a
 * single paid turn. Queued jobs share the deadline. There is no timed wake-up. */
export function block(store, doc, active, provider, body, preview = false) {
  fields(body, ['approved', 'blockId', 'expectedVersion', 'slots', 'requests', 'seconds'])
  const name = id(body.blockId)
  ensure(name.length <= 88, 'Choose a shorter block ID')
  const { slots, seconds, expectedVersion } = body
  ensure(Number.isSafeInteger(slots) && slots > 0 && slots <= 4, 'Choose 1–4 concurrent clients')
  ensure(Number.isSafeInteger(seconds) && seconds >= 5 && seconds <= 900, 'Work for 5 to 900 seconds')
  const requests = unique(
    list(body.requests).map((x) => settings({ ...x, seconds })),
    (r) => r.problem,
    'Problem in block',
  )
  ensure(requests.length >= 1 && requests.length <= 8, 'Assign one to eight ready Problems')
  const pid = doc.id
  const existing = store.runs(pid)
  const previous = existing.filter((j) => j.block?.id === name).sort((a, b) => a.block.order - b.block.order)
  if (previous.length) {
    ensure(
      previous.length === requests.length &&
        previous.every(
          (j, i) => equal(j.request, requests[i]) && j.block.slots === slots && j.version === expectedVersion,
        ),
      'Block ID already used',
    )
    return { jobs: previous, replayed: true }
  }
  ensure(doc.state.version === expectedVersion, 'This project changed. Preview work again.')
  const ready = work(doc.state, existing).available
  const start = Date.now()
  const jobs = requests.map((request, i) => {
    ensure(
      codingModes.includes(request.mode) && !request.priorRun,
      'Only fresh coding assignments belong in a work block',
    )
    const row = ready.find((r) => r.problem === request.problem)
    ensure(
      row && row.bet === request.bet && equal(row.returns, request.returns),
      'Review each ready Bet and all of its current part Returns before dispatch',
      [request.problem],
    )
    ensure(
      ![...active.values()].some((v) => v.pid === pid && v.problem === request.problem),
      'This Problem already has a running assignment',
    )
    const rid = name + '-r' + (i + 1)
    ensure(!active.has(rid) && !existing.some((r) => r.id === rid), 'Run ID already in use')
    const job = prepare(doc.state, request, rid)
    job.block = { id: name, slots, order: i, size: requests.length }
    job.started = start
    return job
  })
  if (preview) return { jobs }
  ensure(body.approved === true, 'Approve the work block before dispatch')
  for (const job of jobs) store.saveRun(pid, job)
  for (const job of jobs)
    active.set(job.id, { pid, problem: job.request.problem, block: name, abort: new AbortController() })
  let i = 0
  async function perform() {
    while (i < jobs.length) {
      const job = jobs[i++]
      const { abort } = active.get(job.id)
      try {
        await run(job, {
          signal: abort.signal,
          call: provider,
          notify: (changed) => store.saveRun(pid, changed),
          stale: () => drift(store.load(pid).state, job),
        })
      } catch (err) {
        console.error('Cannot retain a work block result', job.id, err.message)
        for (const v of active.values()) if (v.pid === pid && v.block === name) v.abort.abort()
      } finally {
        active.delete(job.id)
      }
    }
  }
  for (let n = 0; n < Math.min(slots, jobs.length); n++) setImmediate(perform)
  return { jobs, replayed: false }
}
