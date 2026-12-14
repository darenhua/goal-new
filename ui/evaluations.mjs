import {
  $,
  action,
  badge,
  block,
  check,
  e,
  emptyBox,
  fmt,
  group,
  note,
  pre,
  save,
  select,
  uid,
} from './common.mjs'
import { create, portable, request } from './storage.mjs'
import { ensure } from '../lib/records.mjs'

const labels = {
  'realizing-intent': 'Team',
  'realizing-intent-alternatives': 'One worker',
  'claude-code': 'Direct Claude Code',
  synthetic: 'Calibration',
  calibrate: 'Calibration',
  team: 'Team',
  alternatives: 'One worker',
}
const endpoint = 'evaluations'
const live = (rec) => ['running', 'checking', 'stopping'].includes(rec.status)
const when = (t) => new Date(t).toLocaleString()
const title = (rec) => labels[rec.plan.mode] + (rec.plan.paired ? ' + direct' : '') + ' · ' + rec.resource
const chips = (summary) =>
  summary.groups
    .map((g) =>
      badge(
        (labels[g.name] ?? g.name) +
          ' · ' +
          (g.noSubmission === g.count ? 'No submission' : g.wins + '/' + g.count),
        g.noSubmission ? 'warn' : g.wins === g.count ? 'good' : 'blue',
      ),
    )
    .join(' ')
function row(rec, enabled) {
  const { id, status, summary } = rec
  const controls =
    (summary
      ? action('evaluation-detail', 'Inspect', id, 'outline-btn', 'eye') +
        action('evaluation-html', 'Save viewer', id, 'quiet', 'downfile')
      : status === 'running'
        ? action('evaluation-stop', 'Stop', id, 'outline-btn')
        : '') +
    (enabled && !live(rec) && status !== 'complete'
      ? action('evaluation-recover', 'Regrade saved episodes', id, 'outline-btn', 'reset')
      : '')
  return (
    '<article class="brief-row"><div class="section-head"><strong>' +
    e(title(rec)) +
    '</strong>' +
    badge(status, status === 'complete' ? 'good' : live(rec) ? 'blue' : 'warn') +
    '</div>' +
    '<small>' +
    e(when(rec.started)) +
    ' · ' +
    e(id) +
    '</small>' +
    (summary ? '<div class="actions">' + chips(summary) + '</div>' : '') +
    '<p>' +
    e(rec.note) +
    '</p>' +
    (controls ? '<div class="actions">' + controls + '</div>' : '') +
    '</article>'
  )
}
function episodeDetail(data, x) {
  const label = labels[x.agent] + ' · ' + x.protocol
  const body =
    '<div class="actions">' +
    badge(x.success ? 'Confirmed' : x.exit, x.success ? 'good' : 'warn') +
    badge(x.submissions.length + ' submissions') +
    (x.agent === 'synthetic' ? badge(x.credits + ' work units') : badge(fmt(x.tokens) + ' reported tokens')) +
    (x.incomplete ? badge('Incomplete accounting', 'warn') : '') +
    '</div>' +
    x.submissions
      .map((sub, i) => {
        const visible = sub.reply.confirmed
          ? 'Confirmed'
          : sub.reply.errors.length
            ? 'Reported ' + sub.reply.errors.join(', ')
            : 'No named errors'
        return (
          '<div class="check-row"><div class="section-head"><b>Submission ' +
          (i + 1) +
          '</b>' +
          badge(visible, sub.reply.confirmed ? 'good' : 'warn') +
          '</div>' +
          '<small>Grader saw · ' +
          e(sub.wrong.length ? sub.wrong.join(', ') : 'No mismatches') +
          '</small>' +
          (sub.failure ? note(e(sub.failure), 'warn') : '') +
          group(
            'Submitted service.py',
            pre(sub.source) + '<small class="wrap">SHA-256 · ' + e(sub.file) + '</small>',
          ) +
          '</div>'
        )
      })
      .join('') +
    (!x.submissions.length ? note('No HTTP submission. Only reported usage is available.', 'warn') : '') +
    (data.lessons[x.id]
      ? action('evaluation-project', 'Open as project', x.id, 'outline-btn', 'layers')
      : x.agent !== 'synthetic' && x.submissions.length
        ? note('This episode lacks the records needed for a project. See the saved viewer.', 'warn')
        : '')
  return data.kind === 'calibration'
    ? group(
        label +
          ' · ' +
          (x.submissions[0]?.wrong.join('') || '∅') +
          ' · ' +
          (x.success ? 'Confirmed' : x.exit),
        body,
      )
    : block(label, body)
}
export const localEvaluations = {
  async evaluations(container, nav) {
    container.innerHTML = nav + '<div id="evaluation-panel" class="stack"></div>'
    if (portable) {
      $('#evaluation-panel').innerHTML = block(
        'Start a local evaluation',
        '<p>The recorded comparisons and calculations work offline. Fresh grading runs in the local server, which keeps your SQLite history on disk.</p>' +
          pre('node cli.mjs serve') +
          '<p>Open Eval lab → Local runs at http://127.0.0.1:4177/ to run the synthetic calibration or approve a Claude Code trial.</p>',
      )
      return
    }
    await this.refreshEvaluations()
  },
  async refreshEvaluations() {
    clearTimeout(this.poll)
    const generation = this.renderId
    const { enabled, runs } = await request(endpoint)
    const panel = $('#evaluation-panel')
    if (!panel || generation !== this.renderId) return
    const busy = runs.some(live)
    const disabled = busy ? 'disabled' : ''
    const start = enabled
      ? '<div class="pair">' +
        block(
          'Test a coding agent',
          '<p>Run the default team or one worker on a three-choice HTTP service. Add a direct Claude Code comparison if you want a matched pair.</p>' +
            action('evaluation-plan', 'Set up a trial', '', 'primary', 'agent', disabled) +
            '<small>Uses a signed-in Claude Code account after review.</small>',
        ) +
        block(
          'Check the math',
          '<p>Grade all eight starting error sets under three review protocols. Compare the 24 results with the predicted recovery regions.</p>' +
            action('evaluation-calibrate', 'Run calibration', '', 'outline-btn', 'proof', disabled) +
            '<small>Local CPU only. No model calls.</small>',
        ) +
        '</div>'
      : note(
          'New trials require the local server with agents enabled and the matching veil grader installed.',
        )
    const history = runs.length
      ? runs.map((rec) => row(rec, enabled && !busy)).join('')
      : emptyBox('No local evaluations yet.')
    panel.innerHTML =
      start +
      block(
        'Saved on this machine',
        '<small>All projects share this history. New trials stay separate from the recorded cohorts. Scores count confirmed HTTP episodes.</small>' +
          history,
        action('evaluation-refresh', 'Refresh', '', 'link', 'reset'),
      )
    if (busy) this.poll = setTimeout(() => this.refreshEvaluations().catch((err) => this.error(err)), 1500)
  },
  async trialForm(prior) {
    const generation = this.renderId
    this.evalTasks ??= await request(endpoint + '/catalog')
    if (generation !== this.renderId) return
    const tasks = this.evalTasks
    this.modal(
      'Set up a coding trial',
      select(
        'agent-policy',
        'Agent',
        [
          ['team', 'Default team · coordinate, implement and review'],
          ['alternatives', 'One worker · prewrite interpretations and switch disclosed choices'],
        ],
        prior?.mode ?? 'team',
      ) +
        select(
          'service',
          'Service',
          tasks.map((x) => [x.index, x.index + ' · ' + x.resource + ' · ' + x.protocol]),
          prior?.index ?? 0,
        ) +
        '<div id="task-brief"></div>' +
        check(
          'paired',
          'Also run direct Claude Code on the same task and target. This adds a second provider episode.',
          'yes',
          prior?.paired ?? false,
        ) +
        '<small>Each service uses a fixed target for seed 42. No hints. Earlier exposure to a service can affect later comparisons.</small>',
      (fd) =>
        this.confirmEvaluation({
          mode: fd.get('agent-policy'),
          index: +fd.get('service'),
          paired: fd.has('paired'),
        }),
      'Review trial',
      'wide',
    )
    const selectTask = $('[name=service]')
    selectTask.onchange = () => {
      const x = tasks[+selectTask.value]
      $('#task-brief').innerHTML =
        note(e(x.choices.map((c) => c.id + ' · ' + c.label).join('    '))) +
        group('Public task and HTTP contract', pre(x.prompt))
    }
    selectTask.onchange()
  },
  confirmEvaluation(plan) {
    const free = plan.mode === 'calibrate'
    const task = free ? null : this.evalTasks[plan.index]
    this.evalDraft = plan
    const id = uid('trial')
    const heading = free ? 'Run local calibration' : 'Approve provider usage'
    const description = free
      ? '<p>Run 24 synthetic HTTP episodes with a fixed reference service, nine work units and two reviews per episode. The viewer and SQLite records stay on this machine.</p>' +
        note('No client or provider account is used.')
      : '<div class="actions">' +
        badge(labels[plan.mode]) +
        ' ' +
        badge(task.resource) +
        ' ' +
        badge(task.protocol) +
        ' ' +
        badge(plan.paired ? '2 episodes' : '1 episode') +
        '</div>' +
        '<p>Claude Code Haiku will receive the public contract, choice labels and permitted feedback. The team uses scoped role prompts. The direct comparison, if selected, uses the veil submit and budget tools. These runs have no access to your project files.</p>' +
        note(
          '<b>Per episode · ' +
            fmt(task.caps.credits * task.rate) +
            ' reported tokens · ' +
            task.caps.reviews +
            ' reviews · ' +
            task.caps.seconds +
            ' seconds</b><p>Provider calls can cross token thresholds. Usage can be charged even if no candidate is submitted. Setup and regrading take additional time.</p>',
          'warn',
        ) +
        '<p>' +
        (plan.mode === 'team'
          ? 'The team has a $0.40 client limit per assignment, with up to two assignments.'
          : 'The worker has one $0.40 assignment. A disclosed correction can only change prewritten switches.') +
        (plan.paired ? ' Direct Claude Code has a separate $1.00 client limit.' : '') +
        '</p>' +
        group('Public task', pre(task.prompt) + pre(task.choices)) +
        check(
          'approved',
          'I approve the displayed ' +
            (plan.paired ? 'two episodes' : 'single episode') +
            ' using my signed-in Claude Code account.',
          'yes',
          false,
          'required',
        ) +
        action('evaluation-edit', 'Edit trial', '', 'quiet', 'back')
    this.modal(
      heading,
      description,
      async (fd) => {
        ensure(free || fd.has('approved'), 'Approval required')
        await request(endpoint, { id, plan, approved: free ? 'calibration' : 'provider' })
        this.close()
        await this.refreshEvaluations()
      },
      free ? 'Start 24 checks' : 'Start trial',
      'wide',
    )
  },
  async handleEvaluation(act, v) {
    switch (act) {
      case 'evaluation-refresh':
        await this.refreshEvaluations()
        break
      case 'evaluation-plan':
        await this.trialForm()
        break
      case 'evaluation-edit':
        await this.trialForm(this.evalDraft)
        break
      case 'evaluation-calibrate':
        this.confirmEvaluation({ mode: 'calibrate', paired: false, index: 0 })
        break
      case 'evaluation-stop':
        await request(endpoint + '/' + v + '/stop', {})
        await this.refreshEvaluations()
        break
      case 'evaluation-recover':
        await request(endpoint + '/' + v + '/recover', {})
        await this.refreshEvaluations()
        break
      case 'evaluation-html': {
        const { html } = await request(endpoint + '/' + v + '/viewer')
        save(v + '.html', html, 'text/html')
        break
      }
      case 'evaluation-detail': {
        const data = (this.localResults = await request(endpoint + '/' + v))
        this.modal(
          'Saved evaluation · ' + data.batch,
          '<div class="actions">' +
            chips(data) +
            action('evaluation-html', 'Save viewer', v, 'outline-btn', 'downfile') +
            '</div>' +
            '<small>' +
            data.episodes +
            ' of ' +
            data.expected +
            ' episodes saved. Only the reported group was disclosed during a trial. The full mismatch list is available after grading.</small>' +
            data.rows.map((x) => episodeDetail(data, x)).join(''),
          null,
          '',
          'wide',
        )
        break
      }
      case 'evaluation-project': {
        const copy = this.localResults.lessons[v]
        ensure(copy, 'No project trace for this episode')
        const doc = await create(copy)
        this.adopt(doc, 'app', null, 'results')
        break
      }
      default:
        return false
    }
    return true
  },
}
