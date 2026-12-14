import { root, all, ensure, once, outcome, get, settled } from '../lib/records.mjs'
import { work, running } from '../lib/work.mjs'
import { sourceFiles, partFiles, assemble } from '../agents/context.mjs'
import { request, readRuns } from './storage.mjs'
import {
  $,
  $$,
  e,
  fmt,
  uid,
  action,
  title,
  short,
  check,
  field,
  area,
  select,
  group,
  badge,
  note,
  pre,
  refBtn,
  block,
  emptyBox,
  tone,
  lines,
} from './common.mjs'

export const stages = {
  finding: ['Finding ready', 'Return', 'purple'],
  answered: ['Answer recorded', 'Results', 'purple'],
  plan: ['Needs a Bet', 'Design', ''],
  judge: ['Outcome ready', 'Judge', 'good'],
  return: ['Delivery needed', 'Return', 'blue'],
  usable: ['Applicable', 'Results', 'good'],
  repair: ['Stale output', 'Review', 'warn'],
  waiting: ['Waiting for parts', 'Inspect', ''],
  investigate: ['Investigation', 'Observe', 'purple'],
  ready: ['Ready to code', 'Assign', 'blue'],
  inspect: ['Candidate ready', 'Inspect', 'good'],
  question: ['Answer needed', 'Answer', 'warn'],
  questionChanged: ['Question · intent changed', 'Review', 'warn'],
  late: ['Context changed', 'Inspect', 'warn'],
  revise: ['Check pins', 'Replace', 'warn'],
  running: ['In progress', 'Watch', 'blue'],
}
const clients = [
  ['claude', 'Claude Code'],
  ['codex', 'Codex'],
]
const workView = (s, row) => {
  const [state, next, tone] = stages[row.stage]
  const status = badge(state, tone)
  const id = row.problem
  const label =
    row.relation === 'focus' ? 'Root' : row.relation === 'part' ? 'Required part' : 'Investigation'
  const pending =
    row.stage === 'waiting'
      ? '<div class="actions">' +
        row.missing.map((p) => action('node', title(s, p), p, 'link')).join('') +
        '</div>'
      : ''
  const text =
    row.status && !row.status.ok && row.stage === 'repair'
      ? '<small>' + e(row.status.reason) + '</small>'
      : ''
  return (
    '<div class="queue-row"><div style="--depth:' +
    Math.min(row.depth, 5) +
    '">' +
    action('node', title(s, id), id, 'link') +
    '<small>' +
    e(label) +
    (row.open ? ' · ' + row.open + ' open' : '') +
    '</small></div><div>' +
    status +
    pending +
    text +
    '</div>' +
    '<div>' +
    action('queue-next', next, id, 'outline-btn', 'side') +
    '</div></div>'
  )
}
export const workbench = {
  queue() {
    return (
      '<div class="kicker">Work queue</div><div class="heading"><div><h1>' +
      e(this.doc.name) +
      '</h1><p class="objective">See what can run, what needs you and which parts still need to return.</p></div>' +
      '<div class="actions">' +
      action('tab', 'Review changes', 'review', 'outline-btn', 'time') +
      action('reload', 'Refresh', '', 'outline-btn', 'reset') +
      '</div></div><div class="stack" id="queue-content"><p>Reading the selected reduction…</p></div>'
    )
  },
  async refreshQueue() {
    const render = this.renderId
    const jobs = !this.past ? await readRuns(this.doc) : []
    const el = $('#queue-content')
    if (this.renderId !== render || !el) return
    this.jobs = jobs
    const s = this.s
    const board = (this.board = work(s, jobs))
    const ready = board.available
    const counts =
      '<div class="overview">' +
      [
        [ready.length, 'Ready to code'],
        [board.running, 'In progress'],
        [board.decisions.length, 'Need attention'],
        [board.rows.filter((r) => r.stage === 'usable').length, 'Applicable'],
      ]
        .map(([n, text]) => '<div><strong>' + n + '</strong><span>' + text + '</span></div>')
        .join('') +
      '</div>'
    const workBtn =
      this.enabled && ready.length ? action('block', 'Start work block', '', 'primary', 'agent') : ''
    const blocks = new Map()
    for (const job of jobs) {
      const id = job.block?.id ?? job.id
      if (!blocks.has(id)) blocks.set(id, [])
      blocks.get(id).push(job)
    }
    const visits = [...blocks.values()]
      .map((group) => {
        const total = group.reduce((n, j) => n + j.usage.tokens, 0)
        const live = group.some(running)
        const batch = group[0].block
        const head = batch
          ? '<div class="section-head"><strong>' +
            group.length +
            ' assignments</strong>' +
            badge(batch.slots + ' concurrent') +
            '</div>'
          : ''
        return (
          '<div class="stack">' +
          head +
          group
            .map(
              (j) =>
                '<button class="job-row" data-act="other-job" data-value="' +
                e(j.id) +
                '"><strong>' +
                e(title(s, j.request.problem)) +
                '</strong>' +
                badge(j.status, tone(j.status)) +
                '<small>' +
                e(short(j.request.instruction, 90)) +
                '</small><span class="meta">' +
                j.turns.length +
                ' turns · ' +
                fmt(j.usage.tokens) +
                ' tokens</span></button>',
            )
            .join('') +
          (batch
            ? '<div class="data-row"><small>' +
              fmt(total) +
              ' metered tokens</small>' +
              (live ? action('stop-block', 'Stop block', batch.id, 'outline-btn') : '') +
              '</div>'
            : '') +
          '</div>'
        )
      })
      .join('<hr>')
    const inactive = all(s, 'bet').filter(
      (b) => !settled(s, b.id) && !board.rows.some((x) => x.problem === b.problem.id),
    )
    const prompts = board.questions
      .map((x) => {
        const j = jobs.find((job) => job.id === x.run)
        return (
          '<div class="brief-row"><div class="section-head">' +
          action('other-job', title(s, x.problem), j.id, 'link', 'note') +
          badge(x.changed ? 'Context changed' : 'Answer needed', 'warn') +
          '</div><p>' +
          e(j.question.text) +
          '</p><div class="actions">' +
          refBtn(x.subject) +
          action('other-job', 'Open question', j.id, 'outline-btn', 'side') +
          '</div></div>'
        )
      })
      .join('')
    el.innerHTML =
      counts +
      '<div class="columns"><div class="stack">' +
      (prompts ? block('Coordinator questions', prompts) : '') +
      block('Selected work', board.rows.map((row) => workView(s, row)).join(''), workBtn) +
      (inactive.length
        ? block(
            'Outside the selected reduction',
            '<p>These open attempts remain available in history.</p><div class="actions">' +
              inactive.map((b) => action('result', b.id, b.id, 'link')).join('') +
              '</div>',
          )
        : '') +
      note(
        this.enabled
          ? 'Start a work block to give ready Problems a shared cutoff and separate coding assignments. Submitted files are reviewed separately. After child approval, return the exact result and judge the parent integration.'
          : 'Start the local server for coding assignments. You can continue manually here.',
      ) +
      '</div><div class="stack side-stack">' +
      block(
        'Assignment history',
        visits ||
          emptyBox(
            'No assignments in this project.',
            action('goto-agent', 'Plan from the root', root(s), 'link', 'agent'),
          ),
      ) +
      block('Attention needed', this.relianceSummary()) +
      '</div></div>'
    if (jobs.some(running))
      this.poll = setTimeout(() => this.refreshQueue().catch((e) => this.error(e)), 1500)
  },
  relianceSummary() {
    const s = this.s
    return (
      this.board.decisions
        .map(
          (r) =>
            '<div class="data-row">' +
            action('node', title(s, r.problem), r.problem, 'link') +
            '<small>' +
            e(stages[r.stage][0]) +
            '</small></div>',
        )
        .join('') || emptyBox('No decisions waiting at selected Problems.')
    )
  },
  nextAction(id) {
    const row = this.board.rows.find((r) => r.problem === id)
    const { stage, run, bet } = row
    if (['running', 'question', 'questionChanged', 'inspect', 'late'].includes(stage)) {
      this.activeId = run
      return this.navigate(id, 'agents', bet)
    }
    if (['usable', 'return'].includes(stage)) {
      const producer = get(this.s, row.head).producer?.id
      this.navigate(id, 'results', producer)
      if (stage === 'return') this.returnForm(producer)
      return
    }
    this.navigate(id, bet ? 'results' : 'space', bet)
    if (stage === 'finding') this.returnForm(bet)
    if (stage === 'plan') this.betForm()
    if (stage === 'ready' && this.enabled) this.assignment('team', bet)
  },
  workBlock(previous = null) {
    const state = this.s
    const choices = this.board.available
    const draft = previous ?? { settings: {}, rows: {} }
    const config = draft.settings
    const individual = choices
      .map((row, i) => {
        const problem = row.problem
        const b = once(state, row.bet, 'bet')
        const latest = b.origin.priorBet && outcome(state, b.origin.priorBet)?.candidate
        const from = latest ?? b.baseline
        const files = from ? sourceFiles(get(state, from).content) : {}
        const card = draft.rows[problem] ?? {}
        const fallback =
          title(state, problem)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '') || 'module'
        const modules = new Set(row.returns.flatMap((id) => Object.keys(partFiles(state, [id]))))
        const free = Object.keys(files).filter((name) => !modules.has(name))
        const paths = free.length
          ? free
          : [modules.has(fallback + '.py') ? 'integration.py' : fallback + '.py']
        return (
          '<fieldset><legend>' +
          check('include', title(state, problem), i, card.include ?? i < Math.min(2, choices.length)) +
          '</legend><div class="stack" id="item-' +
          i +
          '">' +
          note(
            '<b>' +
              e(b.hypothesis) +
              '</b><p>' +
              e(b.procedure) +
              '</p><small>Starting files · ' +
              e(Object.keys(files).join(', ') || 'blank') +
              ' · ' +
              row.returns.length +
              ' required Returns</small>',
          ) +
          (modules.size
            ? check(
                'parts' + i,
                'Use exact returned modules as read-only files, replacing any earlier copies · ' +
                  [...modules].join(', '),
                'yes',
                card.includeParts ?? true,
              )
            : '') +
          area(
            'task' + i,
            'Assignment',
            card.task ??
              'Implement this Bet. Follow the required observations and preserve compatible interfaces.',
            2,
          ) +
          area(
            'paths' + i,
            'Allowed files',
            card.paths ?? paths.join('\n'),
            2,
            'One relative path per line. The candidate will include all supplied files.',
          ) +
          select(
            'runtime' + i,
            'Check with',
            [
              ['python', 'Python'],
              ['node', 'Node.js · ES module'],
            ],
            card.runtime ?? 'python',
          ) +
          area('test' + i, 'Isolated check · optional', card.check ?? '', 3, '', false) +
          '</div></fieldset>'
        )
      })
      .join('')
    const options =
      note(
        'Choose independent assignments. All share one cutoff starting at dispatch. A change of intent can stop one assignment while others continue.',
      ) +
      '<div class="pair">' +
      select('client', 'Coding client', clients, config.client) +
      select('reviewClient', 'Fresh reviewer', clients, config.reviewClient ?? 'codex') +
      '</div>' +
      '<div class="pair">' +
      select(
        'turns',
        'Per Problem',
        [
          ['1', 'One worker'],
          ['3', 'Coordinator, worker, reviewer'],
          ['5', 'Team with one repair'],
          ['6', 'Adaptive team · up to six turns, can pause to ask'],
        ],
        config.turns ?? '3',
      ) +
      field('slots', 'Max simultaneous clients', config.slots ?? 2, {
        type: 'number',
        attr: 'min="1" max="4"',
      }) +
      '</div>' +
      '<div class="pair">' +
      field('seconds', 'Shared cutoff · seconds', config.seconds ?? 180, {
        type: 'number',
        attr: 'min="5" max="900"',
      }) +
      field('cost', 'Claude cap per Problem · $', config.cost ?? 0.5, {
        type: 'number',
        attr: 'min="0.05" max="5" step="0.01"',
      }) +
      '</div>' +
      individual
    this.modal(
      'Ready work',
      options,
      async (fd) => {
        const settings = Object.fromEntries(
          ['client', 'reviewClient', 'turns', 'slots', 'seconds', 'cost'].map((k) => [k, fd.get(k)]),
        )
        const rows = {},
          requests = []
        for (const [i, row] of choices.entries()) {
          const b = once(state, row.bet, 'bet'),
            p = row.problem
          const entry = (rows[p] = {
            include: fd.getAll('include').includes(String(i)),
            task: fd.get('task' + i),
            paths: fd.get('paths' + i),
            check: fd.get('test' + i),
            runtime: fd.get('runtime' + i),
          })
          if (!entry.include) continue
          const latest = b.origin.priorBet && outcome(state, b.origin.priorBet)?.candidate
          const start = latest ?? b.baseline
          const files = start ? sourceFiles(get(state, start).content) : {}
          entry.includeParts = fd.has('parts' + i)
          requests.push(
            assemble(state, {
              mode: settings.turns === '1' ? 'worker' : settings.turns === '6' ? 'adaptive' : 'team',
              problem: p,
              bet: b.id,
              client: settings.client,
              reviewClient: settings.reviewClient,
              instruction: entry.task,
              turns: Number(settings.turns),
              cost: Number(settings.cost),
              paths: lines(entry.paths),
              check: entry.check,
              runtime: entry.runtime,
              files,
              returns: row.returns,
              includeParts: entry.includeParts,
            }),
          )
        }
        ensure(requests.length, 'Choose a Problem to work on')
        const envelope = {
          blockId: uid('work'),
          expectedVersion: state.version,
          slots: Number(settings.slots),
          seconds: Number(settings.seconds),
          requests,
        }
        const ctx = await request('projects/' + this.doc.id + '/plan-block', envelope)
        this.confirmBlock(envelope, ctx.jobs, { settings, rows })
      },
      'Preview work block',
      'wide',
    )
    const sync = () => {
      for (const input of $$('#panel [name=include]')) {
        const row = $('#item-' + input.value)
        row.hidden = !input.checked
        for (const el of $$('input,textarea', row)) el.disabled = !input.checked
      }
    }
    for (const input of $$('#panel [name=include]')) input.onchange = sync
    sync()
  },
  confirmBlock(envelope, jobs, draft) {
    const turns = jobs.reduce((n, j) => n + j.request.turns, 0)
    const usd = jobs.reduce((n, j) => n + j.request.cost, 0)
    this.blockDraft = draft
    const content =
      note(
        '<b>' +
          jobs.length +
          ' assignments · ' +
          turns +
          ' model turns at most</b><p>' +
          envelope.slots +
          ' concurrent · ' +
          envelope.seconds +
          ' seconds total · $' +
          usd.toFixed(2) +
          ' combined Claude cap. Codex usage is bounded by time and turns. Calls in flight may incur charges.</p>',
      ) +
      jobs
        .map((j) =>
          group(
            title(this.s, j.request.problem) + ' · ' + j.request.paths.join(', '),
            pre({
              mode: j.request.mode,
              client: j.request.client,
              reviewClient: j.request.reviewClient,
              turns: j.request.turns,
              context: j.publicData,
            }),
            jobs.length === 1,
          ),
        )
        .join('') +
      '<small>Worker files and observations may be sent to the reviewer. Each candidate stays separate until you record and judge it. This local server must remain running.</small>' +
      check(
        'approved',
        'Authorize these calls with my signed-in clients using only the reviewed inputs.',
        'yes',
        false,
        'required',
      ) +
      action('edit-block', 'Back to settings', '', 'quiet', 'back')
    this.modal(
      'Review work block',
      content,
      async (fd) => {
        ensure(fd.has('approved'), 'Confirm the reviewed scope')
        await request('projects/' + this.doc.id + '/block', { ...envelope, approved: true })
        this.close()
        this.show(false, true)
        this.notify('Work started on ' + jobs.length + ' Problems')
      },
      'Start now',
      'wide',
    )
    this.dirty = true
  },
}
