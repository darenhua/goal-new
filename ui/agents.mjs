import { stepFields, readSteps } from './actual.mjs'
import { all, ensure, get, key, ref, once, outcome } from '../lib/records.mjs'
import { betContext } from '../lib/validity.mjs'
import { answered, replyTo } from '../lib/questions.mjs'
import {
  assemble,
  partFiles,
  checkFiles,
  sourceFiles,
  materialized,
  canAnswerHere,
  context,
} from '../agents/context.mjs'
import { chooseFiles, additionalFiles } from './files.mjs'
import { request, portable, readRuns } from './storage.mjs'
import {
  $,
  $$,
  e,
  fmt,
  icon,
  uid,
  action,
  title,
  short,
  options,
  check,
  field,
  area,
  select,
  group,
  badge,
  note,
  pre,
  block,
  save,
  fileName,
  emptyBox,
  tone,
  lines,
  refBtn,
} from './common.mjs'

const running = (job) => ['running', 'queued', 'checking'].includes(job.status)
const names = {
  plan: 'Plan',
  worker: 'Worker',
  team: 'Coding team',
  review: 'Independent review',
  adaptive: 'Adaptive team',
}
const decisionNames = {
  code: 'Delegate and review',
  probe: 'Try a change',
  review: 'Request review',
  ask: 'Ask the operator',
  handoff: 'Hand back',
}
function duration(job) {
  return Math.max(0, Math.round(((job.ended ?? Date.now()) - job.started) / 1000)) + 's'
}
export function diff(before, after) {
  const a = before ? before.split('\n') : [],
    b = after.split('\n')
  let i = 0,
    k = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  while (k < a.length - i && k < b.length - i && a[a.length - 1 - k] === b[b.length - 1 - k]) k++
  if (k + i === a.length && a.length === b.length) return note('File unchanged.')
  const start = a.slice(Math.max(i - 2, 0), i).map((x) => '  ' + e(x))
  const end = a.slice(a.length - k, a.length - k + 2).map((x) => '  ' + e(x))
  const old = a.slice(i, a.length - k).map((x) => '<del>− ' + e(x) + '</del>')
  const added = b.slice(i, b.length - k).map((x) => '<ins>+ ' + e(x) + '</ins>')
  return '<pre class="diff">' + [...start, ...old, ...added, ...end].join('\n') + '</pre>'
}
export const agents = {
  agents() {
    if (this.past)
      return emptyBox(
        'The pinned scientific history is read-only. Return to the present to see local runs or assign work.',
        action('now', 'Return to present', '', 'primary', 'arrow'),
      )
    if (!this.enabled && portable && !this.doc.demo) return this.agentHelp()
    return '<div id="agent-home" class="stack"><p>Loading local assignments…</p></div>'
  },
  agentHelp() {
    return (
      '<div class="columns"><div class="stack">' +
      block(
        'Connect local coding agents',
        '<p>This copy supports manual authoring and all saved examples. To run Claude Code or Codex, open the source project on your machine and start the local server.</p>' +
          pre('node cli.mjs serve') +
          '<p>Open <strong>http://127.0.0.1:4177</strong> and use Projects & examples to import your exported JSON. No account credentials go in this notebook.</p>' +
          '<div class="actions">' +
          action('export', 'Export this project', '', 'outline-btn', 'downfile') +
          action('sample', 'Inspect a live coding example', 'counter-live', 'primary', 'agent') +
          '</div>',
      ) +
      block(
        'Try the full sequence',
        '<p>The recorded counter candidate comes from Claude Code, followed by an isolated Python check and a separate Codex review. You can inspect it and make your own judgment here.</p>',
      ) +
      '</div></div>'
    )
  },
  async refreshAgents() {
    if (this.past || (!this.enabled && portable && !this.doc.demo)) return
    const render = this.renderId
    const [jobs, models] = await Promise.all([
      readRuns(this.doc),
      !this.enabled ? { clients: {} } : this.models ? Promise.resolve(this.models) : request('clients'),
    ])
    if (render !== this.renderId || !$('#agent-home')) return
    if (this.enabled) this.models = models
    const old = this.jobs.find((j) => j.id === this.activeId)
    this.jobs = jobs
    const mine = jobs.filter((j) => j.request.problem === this.p)
    const selected = mine.find((j) => j.id === this.activeId) ?? mine[0]
    this.activeId = selected?.id
    const route = new URLSearchParams(location.hash.slice(1))
    if (this.activeId) route.set('run', this.activeId)
    else route.delete('run')
    if (location.hash !== '#' + route.toString()) history.replaceState(null, '', '#' + route.toString())
    const remain = mine.some(running)
    const root = $('#agent-home')
    const open = $$('details[open]', root).map((d) => d.querySelector('summary')?.textContent)
    const versions = Object.entries(models.clients)
      .map(
        ([id, ver]) =>
          '<div class="data-row"><strong>' +
          e(id === 'codex' ? 'Codex' : 'Claude Code') +
          '</strong><span class="meta">' +
          e(ver ?? 'Unavailable') +
          '</span></div>',
      )
      .join('')
    const tasks = !this.enabled
      ? note('Recorded assignments · open the local server with agents enabled to run new work.') +
        this.agentHelp()
      : block(
          'Assign work',
          '<p class="muted">Agents use the selected intent, the pinned contract and only the files you share. You decide what to record and accept.</p><div class="role-grid">' +
            [
              ['plan', 'Plan', 'Research intent and propose an Idea, steps or child Problems.', 'space'],
              [
                'team',
                'Code & verify',
                'Coordinate changes, write code, check it and request a separate review.',
                'agent',
              ],
              ['worker', 'Code a slice', 'One worker edits selected files under a single Bet.', 'code'],
              ['review', 'Review', 'Send an existing outcome to a fresh reviewer.', 'eye'],
              [
                'adaptive',
                'Adaptive team',
                'Let the coordinator choose when to ask you, try a change, delegate a repair or request review.',
                'note',
              ],
            ]
              .map(
                ([role, l, desc, i]) =>
                  '<button class="role" data-act="role" data-value="' +
                  role +
                  '" ' +
                  (remain ? 'disabled' : '') +
                  '>' +
                  icon(i, 20) +
                  '<span><strong>' +
                  l +
                  '</strong><small>' +
                  desc +
                  '</small></span>' +
                  icon('side') +
                  '</button>',
              )
              .join('') +
            '</div>' +
            (remain
              ? note(
                  'You can edit intent during a run. The controller rechecks the context before the next turn.',
                )
              : ''),
          action('tab', 'Work queue', 'queue', 'link', 'space'),
        )
    const queue = block(
      'Recent runs',
      mine.length
        ? mine
            .map(
              (j) =>
                '<button data-act="job" data-value="' +
                e(j.id) +
                '" class="job-row ' +
                (selected?.id === j.id ? 'chosen' : '') +
                '"><strong>' +
                e(names[j.request.mode]) +
                '</strong>' +
                badge(j.status, tone(j.status)) +
                '<small>' +
                e(short(j.request.instruction, 72)) +
                '</small><span class="meta">' +
                duration(j) +
                ' · ' +
                fmt(j.usage.tokens) +
                ' tokens</span></button>',
            )
            .join('')
        : emptyBox('No runs at this Problem.'),
    )
    const other = jobs.filter((j) => j.request.problem !== this.p && running(j))
    let details
    try {
      details = selected ? this.jobCard(selected) : intro()
    } catch (error) {
      details = note(
        'Unable to show this run. ' +
          e(error.message) +
          ' ' +
          (running(selected) ? action('stop-job', 'Stop run', selected.id, 'outline-btn') : '') +
          action('download-job', 'Run JSON', selected.id, 'quiet'),
        'warn',
      )
    }
    root.innerHTML =
      '<div class="columns"><div class="stack">' +
      (selected ? details + tasks : tasks + details) +
      '</div><div class="stack side-stack">' +
      queue +
      (this.enabled
        ? block(
            'Local clients',
            versions +
              note(
                'Provider requests use your signed-in client. Claude has a cost cap. Codex is limited by time and turns.',
              ),
          )
        : '') +
      (other.length
        ? block(
            'Running elsewhere',
            other
              .map((j) => action('other-job', title(this.s, j.request.problem), j.id, 'link', 'agent'))
              .join(''),
          )
        : '') +
      '</div></div>'
    for (const d of $$('details', root))
      if (open.includes(d.querySelector('summary')?.textContent)) d.open = true
    if (remain || other.length)
      this.poll = setTimeout(() => this.refreshAgents().catch((e) => this.error(e)), 1500)
    if (old && running(old) && selected?.ended) this.notify('Assignment finished · ' + selected.status)
    function intro() {
      return block(
        'A bounded coding turn',
        '<ol class="steps"><li>Choose a Problem and pin an experiment.</li><li>Inspect what the agent will receive, its allowed files and limits.</li><li>Review proposed files and isolated observations. Record an outcome when ready.</li><li>Judge the checks yourself. An agent recommendation never advances a version.</li></ol>',
      )
    }
  },
  jobCard(job) {
    const x = job.request,
      tag = job.status,
      ready = this.enabled && job.ended && !running(job)
    const active = x.bet && !outcome(this.s, x.bet)
    const idx =
      this.snapshots?.[job.id] ?? job.candidates?.findLastIndex((c) => c.turn === job.candidate?.turn)
    const current = job.candidates?.[idx] ?? job.candidate
    const review = current?.review ?? (x.mode === 'review' ? job.review : null)
    const usage = job.usage
    const meta =
      badge(tag, tone(tag)) +
      ' ' +
      badge('v' + job.version) +
      ' ' +
      badge(duration(job) + ' / ' + x.seconds + 's') +
      (x.bet ? action('result', 'Open Bet', x.bet, 'link', 'result') : '')
    const stages = job.turns
      .map(
        (t) =>
          '<div class="role-step"><strong>' +
          e(t.role === 'lead' ? 'coordinator' : t.role) +
          '</strong><small>' +
          e(t.model) +
          '</small><small>' +
          fmt(Object.values(t.usage).reduce((a, b) => a + b, 0)) +
          ' tokens</small></div>',
      )
      .join('')
    let body =
      '<div class="actions">' +
      meta +
      '</div><p>' +
      e(x.instruction) +
      '</p><div class="stages">' +
      stages +
      '</div>' +
      '<div class="meta">' +
      job.turns.length +
      ' / ' +
      x.turns +
      ' turns · ' +
      fmt(usage.tokens) +
      ' metered tokens' +
      (usage.incomplete ? ' · incomplete billing' : '') +
      ' · $' +
      Number(usage.claudeUSD).toFixed(4) +
      ' Claude usage</div>'
    if (running(job))
      body += note(
        '<span class="spin"></span> ' +
          e(job.events.at(-1)?.note ?? 'Starting client') +
          ' ' +
          action('stop-job', 'Stop run', job.id, 'outline-btn'),
      )
    if (job.error) body += note(e(job.error), 'warn')
    const reply = answered(this.s, job)
    if (job.drift && active && current)
      body += note(
        'Intent changed after dispatch. This run can only be recorded as late evidence. A new Bet is needed for acceptance.',
        'warn',
      )
    if (job.question) {
      const q = job.question
      const targeted = canAnswerHere(this.s, job)
      const canAnswer = ready && active && targeted && !reply
      const canContinue = ready && active && reply?.open && targeted
      const previous = ready && active && !targeted
      const message = targeted
        ? 'Other intent changed. Review the exact subject before answering. Your answer will inform a new assignment.'
        : 'The context or subject has changed. Inspect the earlier version and prepare a fresh assignment against the current intent.'
      body += block(
        'Coordinator question',
        '<p>' +
          e(q.text) +
          '</p><small>' +
          e(q.reason) +
          '</small><div class="actions">' +
          refBtn(q.subject) +
          (canAnswer ? action('answer-question', 'Answer question', job.id, 'primary', 'note') : '') +
          (reply ? refBtn({ id: reply.id, rev: 1 }, 'Recorded answer') : '') +
          '</div>' +
          (reply ? note(e(reply.text) + (reply.open ? '' : '<p>This answer is closed.</p>')) : '') +
          (job.drift && active && (!reply || !targeted) ? note(message, 'warn') : '') +
          (previous ? action('fresh-question', 'Review current work', job.id, 'outline-btn', 'arrow') : '') +
          (canContinue ? action('use-answer', 'Prepare next run', job.id, 'outline-btn', 'arrow') : '') +
          (canAnswer
            ? '<small>Saving your answer leaves the Bet open. No provider will start until you review the next assignment.</small>'
            : ''),
      )
    }
    if (job.decisions?.length) {
      body += group(
        'Coordinator decisions · ' + job.decisions.length,
        job.decisions
          .map(
            (d) =>
              '<div class="check-row"><b>Turn ' +
              d.turn +
              ' · ' +
              e(decisionNames[d.action]) +
              '</b><p>' +
              e(d.reason) +
              '</p>' +
              (d.instruction ? '<small>' + e(d.instruction) + '</small>' : '') +
              (d.afterCandidate ? '<small>After worker turn ' + d.afterCandidate + '</small>' : '') +
              '</div>',
          )
          .join(''),
        !job.question,
      )
    }
    if (job.plan && this.enabled) {
      body += block(
        'Proposed Idea',
        '<p>' +
          e(job.plan.hypothesis) +
          '</p><p>' +
          e(job.plan.procedure) +
          '</p>' +
          (job.research ? group('Research and open questions', pre(job.research)) : '') +
          (job.drift
            ? note(
                'The intent has changed since this plan. Review individual suggestions or request a new plan.',
                'warn',
              )
            : ready
              ? action('review-plan', 'Review the whole plan', job.id, 'primary', 'space')
              : '') +
          '<div class="actions">' +
          action('plan-idea', 'Add as an alternative', job.id, 'outline-btn', 'plus') +
          action('plan-steps', 'Review plan steps', job.id, 'quiet', 'space') +
          '</div>' +
          job.plan.parts
            .map(
              (p, i) =>
                '<div class="check-row">' +
                badge(p.use) +
                ' <b>' +
                e(p.title) +
                '</b><p>' +
                e(p.objective) +
                '</p>' +
                action('plan-part', 'Add to selected Idea', String(i), 'outline-btn', 'plus') +
                '</div>',
            )
            .join('') +
          note('Apply each suggestion explicitly. A new Idea stays unselected until you choose it.'),
      )
    }
    if (job.plan && !this.enabled)
      body +=
        group('Planner proposal', pre(job.plan), true) +
        group('Research and open questions', pre(job.research))
    if (job.strategy) body += group('Coordinator strategy', pre(job.strategy))
    if (current) {
      const buttons =
        (job.candidates?.length ?? 0) > 1
          ? '<div class="actions">' +
            job.candidates
              .map((c, i) =>
                action(
                  'attempt-source',
                  'Turn ' + c.turn + ' · ' + (c.verification?.status ?? 'unchecked'),
                  String(i),
                  idx === i ? 'outline-btn' : 'quiet',
                ),
              )
              .join('') +
            '</div>'
          : ''
      const check = current.verification
      body +=
        buttons +
        '<div class="candidate"><div class="section-head"><h3>Proposed change</h3>' +
        (check ? badge('Check · ' + check.status, check.status === 'passed' ? 'good' : 'warn') : '') +
        '</div><small>Worker report before verification</small><p>' +
        e(current.summary) +
        '</p><span class="meta wrap">' +
        e(current.snapshot) +
        '</span>' +
        Object.entries(current.files)
          .map(([path, code]) =>
            group(
              path,
              diff(x.files[path], code) +
                action('save-source', 'Download file', path, 'outline-btn', 'downfile'),
              true,
            ),
          )
          .join('') +
        (check
          ? '<div class="section-head"><h4>Isolated ' +
            (x.runtime === 'node' ? 'Node' : 'Python') +
            ' check</h4>' +
            badge(check.status, check.status === 'passed' ? 'good' : 'warn') +
            '</div>' +
            pre(check.output || 'No text was printed.') +
            group(
              'Checked input and hashes',
              pre({ check: x.check, checkedFiles: current.checkedFiles, readFiles: job.readHashes }),
            )
          : note('No automated check was recorded for this candidate.')) +
        '</div>'
    }
    if ((ready || current?.practice) && current && this.doc.exercise && x.bet) {
      const result = current.practice
      const report = result?.reply
      const bodyText = result
        ? note(
            '<b>' +
              e(report.confirmed ? 'HTTP confirmed' : 'HTTP mismatch · ' + report.errors.join(', ')) +
              '</b><p>' +
              e(result.resource + ' · ' + result.protocol) +
              '</p><small class="wrap">service.py SHA-256 · ' +
              e(result.sourceHash) +
              '</small>',
            report.confirmed ? 'good' : 'warn',
          )
        : this.practice && active && !job.drift
          ? action('run-practice', 'Check service.py with veil', job.id, 'outline-btn', 'proof')
          : note(
              this.practice
                ? 'A practice review needs a current run without a recorded outcome.'
                : 'Restore the bundled veil grader or set VEIL_DIR to use the HTTP reviewer.',
            )
      body += block(
        'HTTP practice review',
        bodyText +
          '<small>This branch is outside the scored trial. Only the first failing group is shown. A review applies to this exact turn.</small>',
      )
    }
    if (review)
      body += block(
        'Reviewer recommendation',
        '<p>' +
          badge(review.verdict, tone(review.verdict)) +
          ' ' +
          e(review.reason) +
          '</p><small>' +
          e(review.next) +
          '</small>',
      )
    body +=
      group('Context at dispatch', pre(job.publicData)) +
      group(
        'Run history',
        job.events
          .map(
            (event) =>
              '<p><span class="meta">' +
              e(new Date(event.at).toLocaleTimeString()) +
              '</span> ' +
              e(event.note) +
              '</p>',
          )
          .join('') + pre(job.pins),
      )
    body +=
      '<div class="actions footbar">' +
      (ready && current && active
        ? action(
            'record-job',
            job.drift ? 'Record late outcome' : job.question ? 'Record with decision' : 'Record outcome',
            job.id,
            job.question ? 'outline-btn' : 'primary',
            'save',
          )
        : '') +
      (ready && current ? action('steer', 'Steer from here', job.id, 'outline-btn', 'arrow') : '') +
      (ready && x.mode === 'review' && review && x.bet
        ? action('review-feedback', 'Draft feedback', job.id, 'outline-btn', 'note')
        : '') +
      (ready && x.bet && !active
        ? action('result', 'Inspect Results Sheet', x.bet, 'outline-btn', 'result')
        : '') +
      action('download-job', 'Run JSON', job.id, 'quiet', 'downfile') +
      '</div>'
    return block(names[x.mode] + ' · ' + title(this.s, this.p), body, refBtn(ref(this.problem)), 'job-card')
  },
  assignment(mode = 'team', betId = null, prior = null, restore = null) {
    if (!this.enabled) {
      this.navigate(this.p, 'agents')
      return
    }
    const s = this.s,
      p = this.p,
      planning = mode === 'plan',
      review = mode === 'review',
      build = !planning && !review
    const available = this.timeline.attempts
      .filter((a) =>
        review ? a.outcome : !a.settlement && !a.outcome && betContext(s, a.bet, this.valid).ok,
      )
      .reverse()
    if (!planning && (!available.length || (prior && betId && !available.some((a) => a.bet.id === betId)))) {
      if (review) {
        this.notify('Record an outcome before requesting independent review.', 'error')
        return
      }
      const previous = prior?.request.bet ?? betId ?? this.timeline.attempts.at(-1)?.bet.id
      this.betForm({
        prior: previous,
        seed: previous
          ? { procedure: once(s, previous, 'bet').procedure, why: 'Recheck the change under current intent.' }
          : null,
        after: (c) => this.assignment(mode, c.id, prior),
      })
      return
    }
    const chosen = available.find((a) => a.bet.id === betId) ?? available[0]
    const possible = all(s, 'return').filter(
      (r) =>
        (r.use === 'part' ? this.h.parts : this.h.investigations).includes(r.child) &&
        this.valid.evaluate(ref(r)).ok,
    )
    const defaults = this.h.parts
      .map((k) => possible.findLast((r) => r.child === k && r.use === 'part' && r.outcome === 'accepted')?.id)
      .filter(Boolean)
    const modelOptions = [
      ['claude', 'Claude Code'],
      ['codex', 'Codex'],
    ]
    const seed = restore ?? prior?.request ?? {}
    const baseline = this.head ? sourceFiles(get(s, this.head).content) : {}
    const fileSets = { baseline, empty: {} }
    let predecessor, previous, history, prevTurn
    const useOrigin = (bet) => {
      predecessor = bet?.origin.priorBet
      previous = build && predecessor ? outcome(s, predecessor) : null
      const priorFiles = previous?.candidate ? sourceFiles(get(s, previous.candidate).content) : {}
      history = previous?.source && this.jobs.find((j) => j.id === previous.source.run && j.ended)
      prevTurn = history?.candidates?.find((c) => c.turn === previous.source.turn)
      delete fileSets.predecessor
      if (Object.keys(priorFiles).length) fileSets.predecessor = priorFiles
    }
    useOrigin(chosen?.bet)
    if (prior) fileSets.turn = materialized(prior, prior.candidate)
    if (restore) fileSets.recent = restore.files
    const initial = restore ? 'recent' : prior ? 'turn' : fileSets.predecessor ? 'predecessor' : 'baseline'
    let files = { ...fileSets[initial] }
    const selectedReturns = seed.returns ?? (build ? defaults : [])
    const canAttach = build && possible.some((r) => Object.keys(partFiles(s, [r.id])).length)
    const defaultPaths = (
      files,
      ids = selectedReturns,
      include = canAttach && (seed.includeParts ?? true),
    ) => {
      const fixed = new Set(include ? ids.flatMap((id) => Object.keys(partFiles(s, [id]))) : [])
      const free = Object.keys(files).filter((k) => !fixed.has(k))
      return free.length ? free : [fixed.has('main.py') ? 'integration.py' : 'main.py']
    }
    const paths = seed.paths ?? (prevTurn ? history.request.paths : defaultPaths(files))
    const sourceChoices = () => [
      ...(fileSets.draft ? [['draft', 'Keep selected files']] : []),
      ...(restore ? [['recent', 'Previous preview']] : []),
      ...(prior ? [['turn', 'Selected turn ' + prior.candidate.turn + ' · ' + prior.id]] : []),
      ...(fileSets.predecessor
        ? [['predecessor', 'Candidate from ' + predecessor + ' · ' + key(previous.candidate)]]
        : []),
      ['baseline', 'Current output · ' + Object.keys(baseline).length + ' source files'],
      ['empty', 'No starting files'],
    ]
    const defaultText = {
      plan: 'Propose a small testable approach and explain what remains unknown.',
      team: 'Implement this Bet within the allowed files. Preserve applicable child work and review the result.',
      adaptive:
        'Choose the next step for this Bet. Ask about missing requirements before guessing. Preserve applicable work and request a review of the change.',
      worker: 'Implement the change for this Bet within the file scope.',
      review: 'Independently judge the observed behavior against each pinned check.',
    }[mode]
    const body =
      (planning
        ? note(
            'The planner may propose a hypothesis, a work order and child Problems. It cannot revise this project.',
          )
        : select(
            'bet',
            'Pinned Bet',
            available.map((a) => [a.bet.id, a.bet.id + ' · ' + short(a.bet.hypothesis, 68)]),
            restore?.bet ?? chosen.bet.id,
          )) +
      area(
        'instruction',
        'Assignment',
        restore?.instruction ??
          (prior
            ? 'Revise the previous candidate to address the review. ' + (prior.review?.next ?? '')
            : defaultText),
        3,
      ) +
      (build
        ? select('start', 'Starting files', sourceChoices(), initial) +
          (available.length > 1
            ? '<small>Switching the Bet keeps your chosen files, write paths and check. Changing the starting files resets the file list and write paths.</small>'
            : '')
        : '') +
      (prior
        ? note('Continues from ' + e(prior.candidate.snapshot) + ' including the selected files.')
        : '') +
      '<div class="pair">' +
      select('client', review ? 'Reviewer' : 'Working client', modelOptions, seed.client) +
      field('model', 'Model · optional', seed.model ?? '', {
        placeholder: 'Haiku or Codex default',
        required: false,
      }) +
      '</div>' +
      (mode === 'team' || mode === 'adaptive'
        ? '<div class="pair">' +
          select('reviewClient', 'Fresh reviewer', modelOptions, seed.reviewClient ?? seed.client) +
          field('reviewModel', 'Review model · optional', seed.reviewModel ?? '', {
            required: false,
            placeholder: 'Default for selected client',
          }) +
          '</div>'
        : '') +
      (!review && possible.length
        ? '<fieldset><legend>Use these Returns</legend>' +
          possible
            .map((r) =>
              check(
                'returns',
                title(s, r.child) + ' · ' + r.bet + ' · ' + r.use + ' · ' + r.id,
                r.id,
                selectedReturns.includes(r.id),
              ),
            )
            .join('') +
          (canAttach
            ? check(
                'includeParts',
                'Include returned modules as read-only files in the check and candidate. New versions replace earlier files of the same name.',
                'yes',
                seed.includeParts ?? true,
              ) + '<div id="part-files"></div>'
            : '') +
          '<small>Selected Returns share their source and evidence with the clients. Without file inclusion, the worker can use them as references.</small></fieldset>'
        : '') +
      (build
        ? area(
            'paths',
            'Files the worker may propose',
            paths.join('\n'),
            2,
            'One relative filename per line. Other supplied files are read-only.',
          )
        : '') +
      (!review
        ? '<div id="source-list"></div><label class="field"><span>Share selected source files · optional</span><input type="file" name="local-files" id="picked-files" multiple><small>Choose UTF-8 files and edit their relative paths below. This selection is added at preview. Replace a file by removing the earlier version first.</small></label><div id="path-fields" class="stack"></div>'
        : '') +
      (build
        ? select(
            'runtime',
            'Check with',
            [
              ['python', 'Python'],
              ['node', 'Node.js · ES module'],
            ],
            seed.runtime ?? history?.request.runtime ?? 'python',
          ) +
          area(
            'check',
            'Isolated check · optional',
            seed.check ?? history?.request.check ?? '',
            4,
            'Uses the selected files in a disposable offline Linux sandbox. Write Python assertions or Node ES module imports and assertions.',
            false,
          )
        : '') +
      '<div class="triple">' +
      field(
        'turns',
        'Max turns',
        seed.turns ?? { team: 3, plan: 2, worker: 1, review: 1, adaptive: 6 }[mode],
        {
          type: 'number',
          attr: mode === 'adaptive' ? 'min="3" max="7"' : 'min="1" max="7"',
        },
      ) +
      field('seconds', 'Seconds', seed.seconds ?? 120, { type: 'number', attr: 'min="5" max="900"' }) +
      field('cost', 'Claude cap · $', seed.cost ?? 0.6, {
        type: 'number',
        attr: 'min="0.05" max="5" step="0.01"',
      }) +
      '</div>' +
      field(
        'tokenCap',
        'Stop before the next turn at this many metered tokens · optional',
        seed.tokenCap ?? '',
        {
          type: 'number',
          required: false,
          attr: 'min="1"',
          hint: 'This checks reported usage between calls. A running call may cross the threshold.',
        },
      ) +
      (mode === 'adaptive'
        ? note(
            'Each coordinator decision uses one turn. It can pause for your input, request code and review, try your check first or stop. Six turns allow two rounds of delegation and review. Answers require a new approval to resume.',
          )
        : '<small>Three team turns cover coordination, coding and review. Five allow a repair and another review. An unanswered or running provider request can still incur costs.</small>')
    this.modal(
      names[mode] + ' · ' + this.problem.title,
      body,
      async (fd) => {
        const x = {
          mode,
          problem: p,
          client: fd.get('client'),
          model: fd.get('model').trim(),
          instruction: fd.get('instruction').trim(),
          seconds: Number(fd.get('seconds')),
          turns: Number(fd.get('turns')),
          cost: Number(fd.get('cost')),
          paths: build ? lines(fd.get('paths')) : [],
          files: review ? {} : checkFiles(await additionalFiles(fd, files)),
          returns: fd.getAll('returns'),
        }
        if (!planning) x.bet = fd.get('bet')
        if (build && fd.get('check').trim()) {
          x.check = fd.get('check')
          x.runtime = fd.get('runtime')
        }
        if (mode === 'team' || mode === 'adaptive') {
          x.reviewClient = fd.get('reviewClient')
          x.reviewModel = fd.get('reviewModel').trim()
        }
        if (fd.get('tokenCap')) x.tokenCap = Number(fd.get('tokenCap'))
        if (seed.feedback?.length) x.feedback = seed.feedback
        if (build) Object.assign(x, origin(fd.get('start')))
        if (canAttach) x.includeParts = fd.has('includeParts')
        const assembled = assemble(s, x)
        const ctx = await request('projects/' + this.doc.id + '/preview', { request: assembled })
        this.confirmAssignment(assembled, ctx, prior, x)
      },
      'Preview assignment',
      'wide',
    )
    let draftOrigin = {}
    const origin = (choice) => {
      if (choice === 'draft') return draftOrigin
      if (choice === 'turn') return { priorRun: prior.id, priorTurn: prior.candidate.turn }
      if (choice === 'recent' && restore.priorRun)
        return { priorRun: restore.priorRun, priorTurn: restore.priorTurn }
      if (choice === 'recent' && restore.notes) return { notes: restore.notes }
      if (choice === 'predecessor')
        return prevTurn
          ? { priorRun: history.id, priorTurn: prevTurn.turn }
          : { notes: 'Starting from the candidate of ' + predecessor + '.' }
      return {}
    }
    const refresh = () => {
      const list = $('#source-list')
      if (!list) return
      if (canAttach) {
        const attached = $('[name=includeParts]').checked
          ? $$('[name=returns]:checked').map((el) => el.value)
          : []
        try {
          const modules = partFiles(s, attached)
          $('#part-files').innerHTML = Object.keys(modules)
            .map(
              (k) =>
                '<p class="wrap">' +
                e(k) +
                ' · read-only' +
                (k in files && files[k] !== modules[k] ? ' · replaces starting version' : '') +
                '</p>',
            )
            .join('')
        } catch (err) {
          $('#part-files').innerHTML = note(e(err.message), 'warn')
        }
      }
      list.innerHTML = Object.entries(files)
        .map(
          ([path, text]) =>
            '<div class="data-row"><span>' +
            e(path) +
            ' · ' +
            fmt(text.length) +
            ' characters</span><button type="button" class="btn quiet" data-remove="' +
            e(path) +
            '">Remove</button></div>',
        )
        .join('')
      for (const b of $$('[data-remove]', list))
        b.onclick = () => {
          files = { ...files }
          const removed = b.dataset.remove
          delete files[removed]
          const writes = $('#panel [name=paths]')
          if (writes)
            writes.value = lines(writes.value)
              .filter((k) => k !== removed)
              .join('\n')
          refresh()
        }
    }
    if (canAttach) for (const box of $$('[name=includeParts], [name=returns]')) box.onchange = refresh
    if (build)
      $('[name=bet]').onchange = (ev) => {
        const start = $('[name=start]')
        draftOrigin = origin(start.value)
        fileSets.draft = { ...files }
        useOrigin(once(s, ev.target.value, 'bet'))
        start.innerHTML = options(sourceChoices(), 'draft')
      }
    if (build)
      $('[name=start]').onchange = (ev) => {
        files = { ...fileSets[ev.target.value] }
        $('[name=paths]').value = (
          ev.target.value === 'turn'
            ? prior.request.paths
            : ev.target.value === 'predecessor' && history
              ? history.request.paths
              : defaultPaths(
                  files,
                  $$('[name=returns]:checked').map((el) => el.value),
                  !!$('[name=includeParts]')?.checked,
                )
        ).join('\n')
        refresh()
      }
    chooseFiles(true)
    refresh()
  },
  confirmAssignment(x, ctx, prior, editable = x) {
    const runId = uid('run')
    const summary =
      note(
        '<b>' +
          e(names[x.mode]) +
          ' · ' +
          e(title(this.s, x.problem)) +
          '</b><p>' +
          e(x.instruction) +
          '</p><p>Up to ' +
          x.turns +
          ' model turns · ' +
          x.seconds +
          ' seconds · $' +
          e(x.cost) +
          ' Claude cap' +
          (x.tokenCap ? ' · ' + fmt(x.tokenCap) + ' token threshold' : '') +
          '</p><p>Client · ' +
          e(x.client) +
          ' ' +
          e(x.model || 'default') +
          (x.reviewClient
            ? ' · Reviewer · ' +
              e(x.reviewClient) +
              ' ' +
              e(x.reviewModel || (x.client === x.reviewClient && x.model) || 'default')
            : '') +
          '</p>',
      ) +
      (x.mode === 'adaptive'
        ? note(
            'The coordinator can choose a worker, request independent review, pause with a question or stop. A checked trial can use a worker before review. Only the displayed files, paths, check and clients are available. No decision changes your project.',
          )
        : '') +
      (x.paths.length ? '<p>Proposed writes · ' + e(x.paths.join(', ')) + '</p>' : '') +
      (ctx.omitted?.length
        ? note(
            'Baseline files withheld from this assignment · ' +
              e(ctx.omitted.join(', ')) +
              (x.paths.length ? '. They will be absent from the proposed version.' : ''),
            'warn',
          )
        : '') +
      group('Exact context sent to the clients', pre(ctx.publicData), true) +
      '<small>Each role runs in fresh context. Later roles can also see strategy, candidate files and check results from this run. No changes are made to a repository or a committed output.</small>' +
      check(
        'approved',
        'I authorize these model calls using my signed-in client and the displayed inputs.',
        'yes',
        false,
        'required',
      ) +
      action('edit-assignment', 'Back to assignment', '', 'quiet', 'back')
    this.pending = { x: editable, prior }
    this.modal(
      'Review before dispatch',
      summary,
      async (fd) => {
        ensure(fd.has('approved'), 'Approval is required')
        const job = await request('projects/' + this.doc.id + '/runs', {
          approved: true,
          request: x,
          expectedVersion: ctx.version,
          runId,
        })
        this.activeId = job.id
        this.navigate(x.problem, 'agents', x.bet)
        this.notify('Assignment started')
      },
      'Start run',
      'wide',
    )
    this.dirty = true
  },
  async handleAgent(act, v) {
    const job = this.jobs.find((j) => j.id === this.activeId)
    const selected = job?.candidates?.[this.snapshots?.[job.id]] ?? job?.candidate
    const base = 'projects/' + this.doc.id + '/runs/'
    if (this.past) return false
    switch (act) {
      case 'work':
        this.navigate(this.p, 'agents')
        break
      case 'assign':
        this.assignment('team', v)
        break
      case 'agent-review':
        this.assignment('review', v)
        break
      case 'role':
        this.assignment(v, this.bet)
        break
      case 'answer-question': {
        ensure(
          job?.id === v && canAnswerHere(this.s, job) && !answered(this.s, job),
          'Open a current question',
        )
        const q = job.question
        this.modal(
          'Answer the coordinator',
          '<div class="actions">' +
            refBtn(q.subject) +
            '</div><p>' +
            e(q.text) +
            '</p>' +
            (job.drift
              ? note(
                  'Intent has changed since this question was asked. The target is still current. This reply is saved on ' +
                    e(key(q.subject)) +
                    '.',
                  'warn',
                ) + group('Context for a new assignment', pre(context(this.s, job.request).publicData), true)
              : '') +
            area('answer', 'Your answer', '', 4, 'Give an observable example when possible.') +
            note(
              'Save a suggestion on this exact version. It stays open until you resolve or dismiss it. To make it a requirement, use Add intent to revise the criterion. No model call starts here.',
            ),
          async (fd) => {
            const command = replyTo(job, fd.get('answer'))
            await this.change(command, {
              tab: 'agents',
              notice: 'Answer saved. Review the assignment before continuing.',
            })
          },
          'Save answer',
        )
        break
      }
      case 'fresh-question':
        ensure(job?.id === v && job.question, 'Select a question')
        this.openBetView(job.request.bet)
        break
      case 'use-answer': {
        const reply = answered(this.s, job)
        ensure(job?.id === v && reply?.open && canAnswerHere(this.s, job), 'Open a current answer first')
        const x = job.request
        ensure(
          !outcome(this.s, x.bet) && betContext(this.s, once(this.s, x.bet), this.valid).ok,
          'The Bet changed. Choose an applicable attempt.',
        )
        const next = {
          ...x,
          feedback: [...new Set([...(x.feedback ?? []), reply.id])],
          instruction: x.instruction + '\nUse my clarification in ' + reply.id + '.',
        }
        if (selected) {
          next.files = materialized(job, selected)
          next.priorRun = job.id
          next.priorTurn = selected.turn
        }
        delete next.notes
        this.assignment('adaptive', x.bet, null, next)
        break
      }
      case 'job':
        this.activeId = v
        this.show(true, true)
        break
      case 'other-job':
        this.activeId = v
        this.navigate(this.jobs.find((j) => j.id === v).request.problem, 'agents')
        break
      case 'run-practice': {
        this.modal(
          'Check this turn in isolation',
          note(
            'Submit the exact service.py from turn ' +
              selected.turn +
              ' to the local offline HTTP grader. No model calls. The reply stays with this practice run. The original benchmark remains unchanged.',
          ) + pre({ service: this.doc.exercise.resource, snapshot: selected.snapshot }),
          async () => {
            await request(base + job.id + '/practice', {
              turn: selected.turn,
              snapshot: selected.snapshot,
              expectedVersion: this.doc.state.version,
            })
            this.close()
            this.show(false, true)
          },
          'Run HTTP practice review',
        )
        break
      }
      case 'stop-job':
        await request(base + v + '/stop', {})
        this.notify('Stop requested')
        break
      case 'download-job':
        save(job.id + '.json', job)
        break
      case 'save-source':
        save(fileName(v), selected.files[v], 'text/plain')
        break
      case 'attempt-source':
        this.snapshots ??= {}
        this.snapshots[job.id] = +v
        this.show(false, true)
        break
      case 'source-job': {
        const matching = await readRuns(this.doc)
        if (!matching.some((j) => j.id === v)) {
          this.notify(
            'The local run log is unavailable in this copy. See recorded evidence on the Results Sheet.',
          )
          break
        }
        this.activeId = v
        this.navigate(this.p, 'agents')
        break
      }
      case 'steer':
        this.assignment(job.request.mode, job.request.bet, {
          ...job,
          candidate: selected,
          review: selected.review,
        })
        break
      case 'edit-assignment': {
        const { x, prior } = this.pending
        this.assignment(x.mode, x.bet, prior, x)
        break
      }
      case 'record-job':
        this.modal(
          'Record agent outcome',
          note(e(selected.summary)) +
            (job.question
              ? note(
                  'The worker proposed this candidate before the coordinator paused. ' + e(job.question.text),
                  'warn',
                ) +
                (job.drift
                  ? ''
                  : area(
                      'questionReason',
                      'Why can this outcome be judged without answering?',
                      '',
                      3,
                      'Recording this outcome ends the question here. Close the form to answer it first.',
                    ))
              : '') +
            note(
              'Records the worker’s changes and all supplied source files in this project, including any read-only files. Exports include this content.',
            ) +
            (job.omitted?.length
              ? note('Absent from the proposed version · ' + e(job.omitted.join(', ')), 'warn') +
                check(
                  'omit',
                  'I intend to leave these files out of the candidate. The previous version stays in history.',
                  'yes',
                  false,
                  'required',
                )
              : '') +
            (job.error ? note(e(job.error), 'warn') : '') +
            stepFields(this.s, once(this.s, job.request.bet, 'bet')) +
            pre({
              status: job.status,
              turn: selected.turn,
              files: Object.keys(materialized(job, selected)),
              snapshot: selected.snapshot,
              test: selected.verification?.status ?? 'Not run',
              httpPractice: selected.practice?.reply,
              suggestion: selected.review?.verdict ?? 'Not reviewed',
            }) +
            (job.drift
              ? note(
                  'This assignment is out of date. It will be marked late. Record it as history, then use a replacement Bet.',
                  'warn',
                )
              : note(
                  'This records the proposed files as an immutable candidate. A human judgment and settlement are still required.',
                )),
          async (fd) => {
            const result = await request(base + job.id + '/record', {
              expectedVersion: this.doc.state.version,
              allowHistorical: job.drift,
              questionReason: fd.get('questionReason'),
              confirmOmissions: fd.has('omit'),
              actualSteps: readSteps(fd, once(this.s, job.request.bet, 'bet')),
              snapshot: selected.snapshot,
              turn: selected.turn,
            })
            this.adopt(result.project, this.p, job.request.bet, 'results')
          },
          'Record outcome',
        )
        break
      case 'review-plan':
        this.adoptPlan(job)
        break
      case 'plan-idea':
        this.editIdea(null, job.plan)
        break
      case 'plan-part':
        this.childForm(job.plan.parts[+v])
        break
      case 'plan-steps':
        this.control('dag', job.plan)
        break
      case 'review-feedback':
        this.addIntent(ref(outcome(this.s, job.request.bet)))
        $('[name=text]').value = job.review.reason
        break
      default:
        return false
    }
    return true
  },
}
