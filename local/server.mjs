import { createServer } from 'node:http'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { ensure, Invalid, id, fields, equal } from '../lib/records.mjs'
import { available } from '../agents/provider.mjs'
import { context, drift, proposal, chosenCandidate, materialized, settings } from '../agents/context.mjs'
import { prepare, run } from '../agents/run.mjs'
import { available as practiceAvailable, review as practiceReview } from './practice.mjs'
import { block } from './blocks.mjs'
import { Library } from './store.mjs'
import { installDemo } from './demo.mjs'
import { readDraft, chatConfig } from './handoff.mjs'
import { Benchmarks } from './benchmarks.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const staticFiles =
  /^\/(?:ui\/[a-z0-9-]+\.(?:mjs|css|svg|woff2)|lib\/[a-z0-9-]+\.mjs|examples\/[a-z0-9-]+\.json|eval\/scores\.json|agents\/(?:context|plan|changes)\.mjs)$/
const mimes = {
  woff2: 'font/woff2',
  mjs: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  json: 'application/json',
}
export function makeServer({ dir, agents = true, provider, benchmarkEnv } = {}) {
  const token = randomBytes(24).toString('hex')
  const active = new Map(),
    reviewing = new Set()
  const store = new Library(dir || join(root, '.local', 'workspace'), {
    isRunning: (pid, id) => active.get(id)?.pid === pid,
  })
  const lab = new Benchmarks(store, agents, benchmarkEnv)
  function resolveRequest(pid, input) {
    if (!input.priorRun) return input
    const prev = store.job(pid, input.priorRun)
    ensure(
      prev.request.problem === input.problem && prev.candidate && prev.ended,
      'Choose a completed attempt for the same Problem',
    )
    const candidate = chosenCandidate(prev, input.priorTurn)
    const base = materialized(prev, candidate)
    const files = input.files ?? base
    const exact = equal(files, base)
    const lineage =
      (exact ? 'Continuing ' : 'Derived with edited files from ') +
      prev.id +
      ' at turn ' +
      candidate.turn +
      ' from ' +
      candidate.snapshot +
      '. '
    return { ...input, priorTurn: candidate.turn, files, notes: lineage + (input.notes ?? '') }
  }
  let clients = null
  const server = createServer(async (req, res) => {
    const header = {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy':
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
    }
    const send = (data, code = 200, mime = 'application/json') => {
      res.writeHead(code, { ...header, 'Content-Type': mime + '; charset=utf-8' })
      res.end(mime === 'application/json' && !Buffer.isBuffer(data) ? JSON.stringify(data) : data)
    }
    try {
      const port = server.address().port,
        host = req.headers.host
      if (!['127.0.0.1:' + port, 'localhost:' + port].includes(host))
        return send({ error: 'Open the loopback workspace address.' }, 403)
      const url = new URL(req.url, 'http://' + host),
        path = url.pathname
      const method = req.method
      if (method === 'GET' && path === '/viewer') {
        // Only the frozen, distributed viewer. No endpoint here for a user's
        // source tree, private local trials, or arbitrary filenames.
        const html = readFileSync(join(root, 'dist/veil-paired.html'), 'utf8')
        const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
          ([, js]) =>
            "'sha256-" + createHash('sha256').update(js.replaceAll('\r\n', '\n')).digest('base64') + "'",
        )
        ensure(hashes.length === 2, 'Rebuild the recorded viewer')
        header['Content-Security-Policy'] =
          "default-src 'none'; script-src " +
          hashes.join(' ') +
          "; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'none'; form-action 'none'; base-uri 'none'"
        return send(html, 200, 'text/html')
      }
      if (method === 'GET' && path === '/')
        return send(
          readFileSync(join(root, 'ui/index.html'), 'utf8').replace('__SESSION__', token),
          200,
          'text/html',
        )
      if (method === 'GET' && staticFiles.test(path) && existsSync(join(root, path)))
        return send(readFileSync(join(root, path)), 200, mimes[path.split('.').at(-1)])
      if (
        req.headers['x-intent-session'] !== token ||
        !['GET', 'POST'].includes(method) ||
        (method === 'POST' && req.headers.origin !== 'http://' + host)
      )
        return send({ error: 'Refresh the local workspace to establish a session.' }, 403)
      let body = null
      if (method === 'POST') {
        ensure(req.headers['content-type']?.split(';')[0] === 'application/json', 'Expected a JSON request')
        const chunks = []
        let n = 0
        for await (const chunk of req) {
          n += chunk.length
          ensure(n <= 16 * 1024 * 1024, 'Maximum request size is 16 MB')
          chunks.push(chunk)
        }
        body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      }
      if (path === '/api/projects') {
        if (method === 'GET')
          return send({ projects: store.list(), agents, practice: agents && practiceAvailable })
        return send(body.demo ? installDemo(store, body.demo) : store.create(body), 201)
      }
      if (path === '/api/clients' && method === 'GET') {
        return send({ agents, clients: agents ? (clients ??= available()) : {} })
      }
      if (path === '/api/evaluations')
        return method === 'GET' ? send(lab.list()) : send(await lab.start(body), 202)
      if (path === '/api/evaluations/catalog' && method === 'GET') return send(await lab.catalog())
      const local = path.match(/^\/api\/evaluations\/(trial-[0-9a-f]{18})(?:\/(stop|viewer|recover))?$/)
      if (local) {
        const [, trial, action] = local
        if (method === 'GET' && (!action || action === 'viewer')) return send(lab.result(trial, !!action))
        if (method === 'POST' && action === 'stop') return send(lab.stop(trial))
        if (method === 'POST' && action === 'recover') return send(lab.recover(trial))
        return send({ error: 'Unknown evaluation action' }, 405)
      }
      const handoff = path.match(/^\/api\/handoffs\/([a-f0-9]{64})$/)
      if (handoff && method === 'GET') return send(readDraft(store, handoff[1]))
      const chat = path.match(/^\/api\/projects\/([^/]+)\/chat$/)
      if (chat && method === 'GET') return send(chatConfig(store, port, chat[1]))
      const match = path.match(
        /^\/api\/projects\/([^/]+)(?:\/(apply|runs|preview|block|plan-block)(?:\/([^/]+)(?:\/(stop|record|practice))?)?)?$/,
      )
      if (!match) return send({ error: 'Unknown route' }, 404)
      const [, pid, action, runId, operation] = match
      const doc = store.load(pid)
      if (!action && method === 'GET') return send(doc)
      if (action === 'apply' && method === 'POST' && !runId) return send(store.apply(pid, body))
      if (action === 'preview' && method === 'POST')
        return send(context(doc.state, resolveRequest(pid, body.request)))
      if ((action === 'block' || action === 'plan-block') && method === 'POST') {
        ensure(agents, 'Provider access is disabled for this server')
        if (runId) {
          ensure(action === 'block' && operation === 'stop', 'Unknown block command')
          const handles = [...active.values()].filter((x) => x.pid === pid && x.block === runId)
          for (const handle of handles) handle.abort.abort()
          return send({ stopping: handles.length })
        }
        const result = block(store, doc, active, provider, body, action === 'plan-block')
        return send(result, action === 'plan-block' || result.replayed ? 200 : 202)
      }
      if (action === 'runs') {
        if (method === 'GET') {
          const jobs = runId ? [store.job(pid, runId)] : store.runs(pid)
          return send(jobs.map((job) => ({ ...job, drift: drift(doc.state, job) })))
        }
        if (!runId) {
          ensure(agents, 'Provider access is disabled for this server')
          fields(body, ['approved', 'request', 'expectedVersion', 'runId'])
          ensure(body.approved === true, 'Authorize this bounded assignment first')
          const rid = id(body.runId ?? 'run-' + randomUUID())
          ensure(rid.length <= 110, 'Choose a shorter run ID')
          const assignment = resolveRequest(pid, body.request)
          const old = store.runs(pid).find((j) => j.id === rid)
          if (old) {
            ensure(
              equal(old.request, settings(assignment)) && old.version === body.expectedVersion,
              'Run ID already used',
            )
            return send(old)
          }
          ensure(
            doc.state.version === body.expectedVersion,
            'This project changed. Check the assignment again.',
          )
          ensure(
            !active.has(rid) &&
              ![...active.values()].some((x) => x.pid === pid && x.problem === body.request.problem),
            'This Problem has a running assignment',
          )
          const job = prepare(doc.state, assignment, rid)
          const abort = new AbortController()
          store.saveRun(pid, job)
          active.set(job.id, { pid, problem: job.request.problem, abort })
          setImmediate(() =>
            run(job, {
              notify: (j) => store.saveRun(pid, j),
              signal: abort.signal,
              call: provider,
              stale: () => drift(store.load(pid).state, job),
            })
              .catch((e) => console.error('Unable to persist run', rid, e.message))
              .finally(() => active.delete(job.id)),
          )
          return send(job, 202)
        }
        if (operation === 'stop') {
          const handle = active.get(runId)
          ensure(handle?.pid === pid, 'That assignment has already stopped')
          handle.abort.abort()
          return send({ stopping: true })
        }
        if (operation === 'practice') {
          ensure(agents && doc.exercise, 'Open a practice branch from Eval lab first')
          const job = store.job(pid, runId)
          ensure(
            !active.has(runId) && job.ended && !reviewing.has(runId),
            'Wait for this run or review to finish',
          )
          ensure(
            doc.state.version === body.expectedVersion && !drift(doc.state, job),
            'This project changed. Review a current assignment.',
          )
          const candidate = chosenCandidate(job, body.turn, body.snapshot)
          if (candidate.practice) return send(candidate.practice)
          reviewing.add(runId)
          try {
            candidate.practice = await practiceReview(doc.exercise, materialized(job, candidate))
            if (job.candidate.turn === candidate.turn) job.candidate.practice = candidate.practice
            store.saveRun(pid, job)
            return send(candidate.practice)
          } finally {
            reviewing.delete(runId)
          }
        }
        if (operation === 'record') {
          ensure(!reviewing.has(runId), 'Wait for the HTTP practice review')
          const job = store.job(pid, runId)
          ensure(!active.has(job.id), 'Wait for the assignment to finish')
          const commandId = 'record-' + runId
          const prior = doc.state.receipts.find((r) => r.commandId === commandId)
          if (!prior && job.omitted?.length)
            ensure(
              body.confirmOmissions === true,
              'Confirm removal of omitted baseline files from the candidate',
              job.omitted,
            )
          const late = prior?.command.source?.late ?? drift(doc.state, job)
          if (!prior && late)
            ensure(
              body.allowHistorical === true,
              'Context changed. Only record this as a late outcome after explicit review.',
            )
          const command = proposal(job, {
            late,
            snapshot: body.snapshot,
            turn: body.turn,
            questionReason: body.questionReason,
          })
          if (body.actualSteps != null) command.actualSteps = body.actualSteps
          return send(store.apply(pid, { command, commandId, expectedVersion: body.expectedVersion }))
        }
      }
      return send({ error: 'Unknown method' }, 405)
    } catch (e) {
      const message =
        e instanceof Invalid
          ? e.message
          : e instanceof SyntaxError
            ? 'Expected valid JSON'
            : e.code
              ? 'Local data could not be read or saved. Check the project directory.'
              : e.message
      return send(
        { error: message, details: e.details ?? [] },
        message.includes('project changed') ? 409 : 400,
      )
    }
  })
  server.stopJobs = () => {
    for (const value of active.values()) value.abort.abort()
    return lab.shutdown()
  }
  return server
}
