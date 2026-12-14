#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Library } from './local/store.mjs'
import { installDemo } from './local/demo.mjs'
import { chatConfig } from './local/handoff.mjs'
import { stdio } from './local/bridge.mjs'
import { makeServer } from './local/server.mjs'
import { reads } from './lib/views.mjs'
import { trace } from './lib/core.mjs'
import { ensure } from './lib/records.mjs'
import { chosenCandidate, materialized, drift } from './agents/context.mjs'
import { reviewReport } from './lib/report.mjs'
import { fromGit, sourceOf, extract } from './local/source.mjs'

const base = fileURLToPath(new URL('.', import.meta.url))
const { positionals: args, values: opts } = parseArgs({
  allowPositionals: true,
  options: {
    dir: { type: 'string' },
    port: { type: 'string', default: '4177' },
    'manual-only': { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  },
})
const [command = 'serve', name, extra, params = '[]'] = args
const dir = resolve(opts.dir ?? join(base, '.local', 'workspace'))
const print = (x) => console.log(JSON.stringify(x, null, 2))
const read = (file) => JSON.parse(readFileSync(file === '-' ? 0 : file, 'utf8'))
const usage = `Realizing Intent 0.8
  node cli.mjs serve [--port 4177] [--manual-only]
  node cli.mjs list
  node cli.mjs import PROJECT examples/nested.json
  node cli.mjs demo PROJECT journey-live|counter-live|practice-live|clarify-live
  node cli.mjs chat PROJECT [--port 4177]
  node cli.mjs bridge [PROJECT] [--port 4177]
  node cli.mjs export PROJECT
  node cli.mjs report PROJECT [SINCE_VERSION]
  node cli.mjs read PROJECT temporal '["identity"]'
  node cli.mjs apply PROJECT envelope.json
  node cli.mjs runs PROJECT
  node cli.mjs from-git PROJECT REPOSITORY recipe.json
  node cli.mjs extract PROJECT RUN-ID NEW-DIRECTORY [TURN]
  node cli.mjs source PROJECT PROBLEM NEW-DIRECTORY [BET]
All commands accept --dir DATA-DIRECTORY. Use - for JSON on stdin.`
try {
  if (opts.help) console.log(usage)
  else if (command === 'serve') {
    const port = Number(opts.port)
    ensure(Number.isInteger(port) && port >= 0 && port <= 65535, 'Invalid port')
    const server = makeServer({ dir, agents: !opts['manual-only'] })
    server.on('error', (e) => {
      console.error('Cannot start local workspace', e.code)
      process.exitCode = 1
    })
    server.listen(port, '127.0.0.1', () =>
      console.log('Realizing Intent · http://127.0.0.1:' + server.address().port + '/\nLocal data · ' + dir),
    )
    for (const sig of ['SIGINT', 'SIGTERM'])
      process.once(sig, () => {
        server.stopJobs()
        server.close()
      })
  } else {
    const db = new Library(dir)
    if (command === 'list') print(db.list())
    else if (command === 'chat' || command === 'bridge') {
      const port = Number(opts.port)
      ensure(Number.isSafeInteger(port) && port >= 1 && port <= 65535, 'Choose the running server port')
      if (command === 'chat') print(chatConfig(db, port, name))
      else await stdio({ store: db, project: name, port })
    } else if (command === 'demo') print({ id: installDemo(db, extra, name).id })
    else if (command === 'import') print({ id: db.create({ projectId: name, trace: read(extra) }).id })
    else if (command === 'apply') print(db.apply(name, read(extra)).receipt)
    else if (command === 'export') {
      const p = db.load(name)
      print({
        format: 'rse-trace/0.8',
        name: p.name,
        description: p.description,
        ...(p.exercise ? { exercise: p.exercise } : {}),
        marks: p.marks,
        commands: trace(p.state),
      })
    } else if (command === 'read') {
      ensure(Object.hasOwn(reads, extra), 'Unknown read. ' + Object.keys(reads).join(', '))
      print(reads[extra](db.load(name).state, ...JSON.parse(params)))
    } else if (command === 'report') {
      const state = db.load(name).state
      print(
        reviewReport(
          state,
          extra == null ? undefined : Number(extra),
          db.runs(name).map((job) => ({ ...job, drift: drift(state, job) })),
        ),
      )
    } else if (command === 'runs') print(db.runs(name))
    else if (command === 'from-git') {
      ensure(args.length === 4, 'Supply a project ID, repository root and JSON recipe')
      const doc = db.create({ projectId: name, trace: fromGit(extra, read(params)) })
      const base = doc.state.records[doc.state.heads.root.id][0].content
      print({ id: doc.id, commit: base.uri, snapshot: base.snapshot })
    } else if (command === 'extract') {
      const job = db.job(name, extra)
      ensure(
        (args.length === 4 || args.length === 5) && job.candidate,
        'Supply a new destination and a run with source',
      )
      print(extract(materialized(job, chosenCandidate(job, args[4] ? Number(args[4]) : null)), params))
    } else if (command === 'source') {
      ensure(args.length === 4 || args.length === 5, 'Choose a Problem, new directory and optional Bet')
      print(extract(sourceOf(db.load(name).state, extra, args[4]), params))
    } else throw new Error(usage)
  }
} catch (e) {
  console.error(e.message, ...(e.details ?? []))
  process.exitCode = 1
}
