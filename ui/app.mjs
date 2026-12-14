import { transfer } from './files.mjs'
import { contributions } from './lineage.mjs'
import { review } from './report.mjs'
import { defaultSince } from '../lib/report.mjs'
import { scenarios } from './scenario.mjs'
import { chat } from './chat.mjs'
import { at, current, ensure, once, root, selection } from '../lib/records.mjs'
import { tree, temporal, summary, feedback } from '../lib/views.mjs'
import { validity } from '../lib/validity.mjs'
import {
  portable,
  data,
  load,
  mutate,
  create,
  listProjects,
  memory,
  projectTrace,
  request,
} from './storage.mjs'
import {
  $,
  e,
  uid,
  action,
  icon,
  iconBtn,
  logo,
  title,
  short,
  options,
  note,
  stateBadge,
  save,
  fileName,
} from './common.mjs'
import { views } from './panels.mjs'
import { edits } from './editor.mjs'
import { agents } from './agents.mjs'
import { workbench } from './work.mjs'
import { planning } from './plan.mjs'
import { comparison } from './comparison.mjs'
import { lab } from './lab.mjs'
import { localEvaluations } from './evaluations.mjs'

const tabs = [
  ['space', 'Spatial', 'space'],
  ['time', 'Temporal', 'time'],
  ['results', 'Results', 'result'],
  ['controls', 'Spec & plan', 'book'],
  ['intent', 'Feedback', 'note'],
  ['agents', 'Agents', 'agent'],
]
const samples = [
  [
    'journey-live',
    'Two shifts · live coding',
    'Follow two parallel workers, a deep change of intent and a new integration with the original increment module.',
  ],
  [
    'clarify-live',
    'When is it the same page?',
    'Inspect a coordinator question, the answer on a child criterion and the worker’s checked Python candidate.',
  ],
  [
    'nested',
    'Drink counter · evolution',
    'Follow three identity attempts, two integrations and one reused result.',
  ],
  ['correction', 'Drink counter · correction', 'See what stays valid when a user challenges a criterion.'],
  ['direct', 'One counter', 'A minimal two-Bet example. No plan or children.'],
  ['design', 'Evidence design', 'Retain a local investigation without growing the Science Tree.'],
  ['replan', 'Plan deviation', 'See a split step, an extra commit and a deliberate replan.'],
  [
    'practice-live',
    'Tickets · live practice',
    'Follow two failed checks, then two targeted changes at child nodes and an isolated HTTP confirmation.',
  ],
  [
    'counter-live',
    'A real coding run',
    'Inspect a Python implementation by Claude Code and the independent Codex review.',
  ],
]
class Workspace {
  constructor() {
    this.tab = 'space'
    this.scope = 'local'
    this.focus = null
    this.v = null
    this.bet = null
    this.collapsed = new Set()
    this.picker = $('#panel')
    this.root = $('#workspace')
    this.jobs = []
    this.isBusy = false
    this.renderId = 0
    document.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-act]')
      if (!b || b.disabled) return
      ev.preventDefault()
      this.runAction(b.dataset.act, b.dataset.value, b).catch((err) => this.error(err))
    })
    document.addEventListener('submit', (ev) => {
      ev.preventDefault()
      const form = ev.target
      if (this.isBusy || !this.submit || !this.picker.open) return
      const button = form.querySelector('button[type=submit]')
      this.isBusy = true
      if (button) button.disabled = true
      Promise.resolve()
        .then(() => this.submit(new FormData(form), form))
        .catch((err) => this.error(err))
        .finally(() => {
          this.isBusy = false
          if (button) button.disabled = false
        })
    })
    this.picker.addEventListener('input', () => {
      this.dirty = true
    })
    this.picker.addEventListener('cancel', (ev) => {
      ev.preventDefault()
      this.dismiss()
    })
    const outside = (ev) => {
      const b = this.picker.getBoundingClientRect()
      return (
        ev.target === this.picker &&
        (ev.clientX < b.left || ev.clientX > b.right || ev.clientY < b.top || ev.clientY > b.bottom)
      )
    }
    let fromBackdrop = false
    this.picker.addEventListener('pointerdown', (ev) => {
      fromBackdrop = outside(ev)
    })
    this.picker.addEventListener('click', (ev) => {
      if (fromBackdrop && outside(ev)) this.dismiss()
      fromBackdrop = false
    })
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') this.root.classList.remove('menu-open')
    })
    document.addEventListener('change', (ev) => {
      if (ev.target.id === 'version') this.snapshot(Number(ev.target.value))
      if (ev.target.id === 'bet-select') this.openBetView(ev.target.value)
    })
    window.addEventListener('popstate', () => this.start().catch((e) => this.error(e)))
  }
  notify(text, style = '') {
    const t = $('#toast')
    t.hidden = false
    t.textContent = text
    t.className = style
    clearTimeout(this.notice)
    this.notice = setTimeout(() => (t.hidden = true), 4500)
  }
  error(err) {
    console.error(err)
    const message = [err.message, ...(err.details || [])].join(' · ')
    if (this.picker.open && $('#form-error')) {
      $('#form-error').textContent = message
      $('#form-error').hidden = false
      $('#form-error').scrollIntoView({ block: 'nearest' })
    } else this.notify(message, 'error')
  }
  modal(heading, body, submit = null, verb = 'Save', style = '', hint = '') {
    clearTimeout(this.latePreview)
    this.dirty = false
    this.submit = submit
    this.picker.className = style
    this.picker.innerHTML =
      '<form><header class="section-head"><div><h2 id="panel-title">' +
      e(heading) +
      '</h2>' +
      (hint ? '<p>' + e(hint) + '</p>' : '') +
      '</div>' +
      iconBtn('close', 'Close dialog', '', 'x') +
      '</header><div class="modal-body stack">' +
      body +
      '</div><div id="form-error" role="alert" hidden></div>' +
      (submit
        ? '<footer class="actions">' +
          action('close', 'Cancel', '', 'quiet') +
          '<button type="submit" class="btn primary">' +
          e(verb) +
          '</button></footer>'
        : '') +
      '</form>'
    if (!this.picker.open) this.picker.showModal()
    this.picker.scrollTop = 0
    const initial = this.picker.querySelector('[autofocus]')
    if (initial) initial.focus()
    else this.picker.querySelector('[data-act=close]')?.focus({ preventScroll: true })
  }
  dismiss() {
    if (this.isBusy) return
    if (!this.submit || !this.dirty || confirm('Discard your unsaved changes?')) this.close()
  }
  close() {
    clearTimeout(this.latePreview)
    this.picker.close()
    this.submit = null
    this.dirty = false
  }
  async start() {
    this.close()
    const { projects, agents, practice } = await listProjects()
    this.enabled = agents
    this.practice = practice
    const q = new URLSearchParams(location.hash.slice(1))
    let draft, issue
    if (q.has('handoff') && !portable) {
      try {
        const hash = q.get('handoff')
        ensure(/^[a-f0-9]{64}$/.test(hash), 'Invalid handoff')
        draft = await request('handoffs/' + hash)
        for (const param of [...q.keys()]) q.delete(param)
        if (draft.project) {
          q.set('project', draft.project)
          q.set('p', draft.problem)
          q.set('tab', draft.kind === 'work' ? 'agents' : 'space')
        }
      } catch (error) {
        issue = error.message
      }
    }
    const target = projects.find((p) => p.id === q.get('project')) ?? projects.find((p) => !p.unavailable)
    this.doc = target
      ? await load(target.id)
      : await create(await data('examples/journey-live'), 'journey-live')
    this.v = q.get('v') ? Number(q.get('v')) : null
    if (!Number.isSafeInteger(this.v) || this.v < 1 || this.v > this.doc.state.version) this.v = null
    this.focus = q.get('p') || root(this.doc.state)
    this.tab = [...tabs.map((t) => t[0]), 'lab', 'queue', 'review'].includes(q.get('tab'))
      ? q.get('tab')
      : 'space'
    if (this.v && ['review', 'queue', 'lab'].includes(this.tab)) this.tab = 'space'
    this.since = q.has('since') ? Number(q.get('since')) : null
    this.jobs = []
    this.bet = q.get('bet') || null
    this.activeId = this.tab === 'agents' ? q.get('run') : null
    this.cohort = ['validation', 'alternatives'].includes(q.get('cohort')) ? q.get('cohort') : 'pilot'
    this.labTab = ['theory', 'changing', 'policies', 'local'].includes(q.get('section'))
      ? q.get('section')
      : 'live'
    this.scope = ['essential', 'local', 'history'].includes(q.get('scope')) ? q.get('scope') : 'local'
    this.show(false)
    if (draft) {
      try {
        await this.openHandoff(draft)
      } catch (error) {
        issue = error.message
      }
    }
    if (issue) this.modal('Review unavailable', note(e(issue), 'warn'))
  }
  adopt(doc, problem = null, bet = null, tab = 'space') {
    this.since = null
    this.doc = doc
    this.focus = problem ?? root(doc.state)
    this.activeId = null
    this.bet = bet
    this.tab = tab
    this.jobs = []
    this.v = null
    this.collapsed.clear()
    this.close()
    this.show()
  }
  async change(c, options = {}) {
    ensure(!this.v, 'Return to the present to edit')
    const doc = await mutate(this.doc, c, options.commandId ?? uid('cmd'))
    this.doc = doc
    if (options.problem) this.focus = options.problem
    if (options.bet) this.bet = options.bet
    if (options.tab) this.tab = options.tab
    this.close()
    this.show(false, true)
    this.notify(options.notice || 'Saved · v' + doc.state.version)
  }
  get past() {
    return this.v !== null
  }
  get s() {
    return this.snapshotState
  }
  get p() {
    return this.focus
  }
  get editing() {
    return !this.past && this.s.bindings[this.p].retention !== 'archived'
  }
  get problem() {
    return current(this.s, this.p)
  }
  get h() {
    return selection(this.s, this.p)
  }
  get head() {
    return this.s.heads[this.p]
  }
  get attempt() {
    return this.timeline.attempts.find((x) => x.bet.id === this.bet) ?? this.timeline.attempts.at(-1)
  }
  cta(act, label, value = '', style = '', symbol = '') {
    return this.editing ? action(act, label, value, style, symbol) : ''
  }
  navigate(p = this.p, tab = 'space', bet = null) {
    this.close()
    this.focus = p
    this.tab = tab
    this.bet = bet
    this.show()
  }
  openBetView(id) {
    const b = once(this.s, id, 'bet')
    this.navigate(b.problem.id, 'results', id)
  }
  snapshot(v, p = this.p, bet = null) {
    this.close()
    this.v = v && v <= this.doc.state.version ? v : null
    this.bet = bet
    this.focus = p
    if (bet) this.tab = 'results'
    else if (['lab', 'queue', 'review'].includes(this.tab)) this.tab = 'space'
    this.show()
  }
  show(push = true, stay = false) {
    clearTimeout(this.poll)
    const oldY = window.scrollY
    this.renderId++
    this.root.classList.remove('menu-open')
    const s = (this.snapshotState = this.v ? at(this.doc.state, this.v) : this.doc.state)
    if (!Object.hasOwn(s.bindings, this.focus)) this.focus = root(s)
    if (this.bet && !s.records[this.bet]?.some((r) => r.type === 'bet' && r.problem.id === this.p))
      this.bet = null
    this.valid = validity(s)
    this.timeline = temporal(s, this.p)
    this.stats = summary(s, this.p)
    const path = new URLSearchParams({ project: this.doc.id, p: this.p, tab: this.tab, scope: this.scope })
    if (this.tab === 'review') {
      if (!Number.isSafeInteger(this.since) || this.since < 0 || this.since > s.version)
        this.since = defaultSince(s)
      path.set('since', this.since)
    }
    if (this.tab === 'lab') {
      if (this.cohort && this.cohort !== 'pilot') path.set('cohort', this.cohort)
      if (this.labTab && this.labTab !== 'live') path.set('section', this.labTab)
    }
    if (this.past) path.set('v', this.v)
    if (this.bet) path.set('bet', this.bet)
    if (this.activeId && this.tab === 'agents' && !this.past) path.set('run', this.activeId)
    const hash = '#' + path.toString()
    if (location.hash !== hash) history[push ? 'pushState' : 'replaceState'](null, '', hash)
    document.title = (this.tab === 'lab' ? 'Eval lab' : this.problem.title) + ' · Realizing Intent'
    const header = ['lab', 'queue', 'review'].includes(this.tab) ? '' : this.intro()
    this.root.innerHTML =
      this.sidebar() +
      '<button id="shade" data-act="menu" aria-label="Hide navigation"></button><main id="main">' +
      this.topbar() +
      '<div class="page">' +
      header +
      '<div id="view">' +
      this[this.tab]() +
      '</div></div></main>'
    window.scrollTo(0, stay ? oldY : 0)
    if (this.tab === 'queue') this.refreshQueue().catch((e) => this.error(e))
    if (this.tab === 'review') this.refreshReview().catch((e) => this.error(e))
    if (this.tab === 'agents') this.refreshAgents().catch((e) => this.error(e))
    if (this.tab === 'lab') this.renderLab().catch((e) => this.error(e))
  }
  sidebar() {
    const rows = tree(this.s, this.scope)
    const hidden = new Set(),
      visible = []
    for (const row of rows) {
      if (hidden.has(row.visibleParent) || this.collapsed.has(row.visibleParent)) {
        hidden.add(row.id)
        continue
      }
      const children = rows.some((x) => x.visibleParent === row.id)
      const active = row.id === this.p && !['lab', 'queue', 'review'].includes(this.tab)
      const mark =
        row.binding.retention === 'archived'
          ? 'archived'
          : row.status?.ok
            ? 'good'
            : row.head
              ? 'warn'
              : row.relation === 'evidence'
                ? 'evidence'
                : ''
      visible.push(
        '<div class="treeitem ' +
          (active ? 'selected' : '') +
          '" style="--level:' +
          row.depth +
          '">' +
          (children
            ? iconBtn(
                'collapse',
                (this.collapsed.has(row.id) ? 'Expand ' : 'Collapse ') + row.title,
                row.id,
                this.collapsed.has(row.id) ? 'side' : 'down',
              )
            : '<span class="elbow"></span>') +
          '<button class="tree-link" data-act="node" data-value="' +
          e(row.id) +
          '" ' +
          (active ? 'aria-current="page"' : '') +
          '><span class="status-dot ' +
          mark +
          '"></span><span>' +
          e(row.title) +
          '</span></button></div>',
      )
    }
    const version = this.doc.state.version
    return (
      '<aside class="sidebar"><div class="brand">' +
      logo +
      'Realizing Intent</div><button class="project-switch" data-act="projects" title="' +
      e(this.doc.name) +
      '">' +
      icon('folder') +
      '<span>' +
      e(this.doc.name) +
      '</span>' +
      icon('down') +
      '</button>' +
      '<div class="aside-heading"><span>Science tree</span>' +
      iconBtn('new', 'New project', '', 'plus') +
      '</div><div class="segments" aria-label="Tree scope">' +
      [
        ['essential', 'Essential'],
        ['local', 'Local'],
        ['history', 'All'],
      ]
        .map(([k, l]) =>
          action(
            'scope',
            l,
            k,
            this.scope === k ? 'chosen' : '',
            '',
            'aria-pressed="' + (this.scope === k) + '"',
          ),
        )
        .join('') +
      '</div>' +
      '<nav class="outline" aria-label="Problems">' +
      visible.join('') +
      (!rows.some((row) => row.id === this.p)
        ? action('scope', 'Show selected in All', 'history', 'muted')
        : '') +
      '</nav>' +
      '<div class="aside-end">' +
      (!this.past
        ? action('tab', 'Review changes', 'review', this.tab === 'review' ? 'current' : '', 'time') +
          action('tab', 'Work queue', 'queue', this.tab === 'queue' ? 'current' : '', 'agent')
        : '') +
      action('tab', 'Eval lab', 'lab', this.tab === 'lab' ? 'current' : '', 'proof') +
      action('projects', 'Projects & examples', '', '', 'folder') +
      action('export', 'Export project', '', '', 'downfile') +
      (!portable ? action('chat', 'Connect chat', '', '', 'note') : '') +
      action('help', 'How it works', '', '', 'help') +
      '<div class="sync"><span class="status-dot ' +
      (memory() ? 'warn' : 'good') +
      '"></span>' +
      e(
        memory()
          ? 'Memory only · export to save'
          : portable
            ? 'Saved in this browser'
            : 'Saved on this machine',
      ) +
      '<span>v' +
      version +
      '</span></div></div></aside>'
    )
  }
  topbar() {
    const s = this.s,
      chain = []
    for (let p = this.p; p; p = s.bindings[p].parent) chain.unshift(p)
    const crumbs =
      this.tab === 'review'
        ? '<strong>Review changes</strong>'
        : this.tab === 'queue'
          ? '<strong>Work queue</strong>'
          : this.tab === 'lab'
            ? '<strong>Evaluation lab</strong>'
            : chain
                .map((p, i) => action('node', title(s, p), p, i === chain.length - 1 ? 'strong' : ''))
                .join(icon('side', 13))
    return (
      '<header class="topbar">' +
      iconBtn('menu', 'Toggle navigation', '', 'menu', 'menu-toggle') +
      '<div class="crumbs">' +
      crumbs +
      '</div><div class="actions">' +
      (['lab', 'queue', 'review'].includes(this.tab)
        ? action('node', 'Back to project', this.p, 'outline-btn', 'back')
        : action('versions', 'v' + s.version, this.p, 'quiet', 'time') +
          iconBtn('reload', 'Reload from storage', '', 'reset') +
          (this.past
            ? action('now', 'Return to present', '', 'primary', 'arrow')
            : this.cta('add-intent', 'Add intent', '', 'primary', 'plus'))) +
      '</div></header>'
    )
  }
  walkthrough() {
    const marks = this.doc.marks
    if (this.past) {
      const i = marks.findIndex((m) => m.version === this.s.version)
      const step = marks[i]
      const nav = step
        ? (i > 0 ? action('checkpoint', 'Previous', i - 1, 'quiet', 'back') : '') +
          (i + 1 < marks.length
            ? action('checkpoint', 'Next step', i + 1, 'primary', 'arrow')
            : action('now', 'Finish replay', '', 'primary', 'check'))
        : ''
      return (
        '<section class="walk past"><div class="step-copy"><small>Read-only history · v' +
        this.s.version +
        (step ? ' · Step ' + (i + 1) + ' of ' + marks.length : '') +
        '</small>' +
        (step ? '<b>' + e(step.title) + '</b><span>' + e(step.note) + '</span>' : '') +
        '</div>' +
        '<div class="actions">' +
        nav +
        action('fork', 'Continue as a copy', '', 'outline-btn', 'layers') +
        '</div></section>'
      )
    }
    if (!marks.length || this.tab !== 'space' || this.p !== root(this.s)) return ''
    return (
      '<section class="walk"><div class="step-copy"><span>' +
      e(this.doc.description || 'Follow the changes in this project.') +
      '</span></div>' +
      action(
        'checkpoint',
        'Replay ' + marks.length + ' ' + (marks.length === 1 ? 'step' : 'steps'),
        '0',
        'outline-btn',
        'time',
      ) +
      '</section>'
    )
  }
  intro() {
    const s = this.s,
      p = this.p,
      f = this.problem,
      h = this.head,
      archive = s.bindings[p].retention === 'archived'
    const total = feedback(s).filter((x) => x.problem === p && x.open).length
    const activeBet = this.timeline.attempts.filter((a) => !a.settlement).length
    const header =
      (this.past ? this.walkthrough() : '') +
      (archive
        ? note(
            'This Problem is archived. ' +
              (!this.past
                ? action('retain', 'Restore to local', 'retained', 'link') +
                  action('route', 'Repair destination', '', 'quiet')
                : ' '),
            'warn',
          )
        : '') +
      '<div class="heading"><div><div class="kicker">' +
      e(
        !s.bindings[p].parent
          ? 'Root problem'
          : s.essential[p]
            ? 'Essential problem'
            : s.bindings[p].retention + ' problem',
      ) +
      stateBadge(h ? this.valid.evaluate(h) : null) +
      '</div>' +
      '<h1>' +
      e(f.title) +
      '</h1><div class="objective">' +
      e(f.objective) +
      '</div></div><div class="actions head-tools">' +
      (this.tab !== 'agents' ? this.cta('work', 'Work with agents', '', 'outline-btn', 'agent') : '') +
      (activeBet
        ? this.cta(
            'open-attempts',
            activeBet + ' open Bet' + (activeBet === 1 ? '' : 's'),
            '',
            'primary',
            'result',
          )
        : this.cta('bet', 'New Bet', '', 'primary', 'plus')) +
      '</div></div>'
    const changed =
      activeBet && this.tab !== 'results' && this.tab !== 'time'
        ? this.timeline.attempts.map((a) => this.changedBet(a.bet, true)).join('')
        : ''
    const practice = this.doc.exercise
      ? note(
          '<b>Practice · ' +
            e(this.doc.exercise.resource) +
            '</b> · This is a separate branch. Its outcomes never change the benchmark score.',
          'blue',
        )
      : ''
    return (
      header +
      (!this.past ? this.walkthrough() : '') +
      practice +
      changed +
      '<nav class="tabs" aria-label="Problem views">' +
      tabs
        .map(
          ([k, l, i]) =>
            '<button data-act="tab" data-value="' +
            k +
            '" class="' +
            (this.tab === k ? 'selected' : '') +
            '" aria-current="' +
            (this.tab === k ? 'page' : 'false') +
            '">' +
            icon(i) +
            l +
            (k === 'intent' && total ? '<span>' + total + '</span>' : '') +
            '</button>',
        )
        .join('') +
      '</nav>'
    )
  }
  async library() {
    const { projects } = await listProjects()
    this.modal(
      'Projects & examples',
      '<div class="actions">' +
        action('new', 'New project', '', 'primary', 'plus') +
        '<label class="btn outline-btn">' +
        icon('upload') +
        'Import JSON<input id="import" type="file" accept=".json,application/json" hidden></label></div>' +
        '<h4>Your projects</h4><div class="list">' +
        projects
          .map(
            (p) =>
              '<button type="button" class="pick" data-act="project" data-value="' +
              e(p.id) +
              '"><span>' +
              e(p.name) +
              '</span><span class="meta">' +
              (p.id === this.doc.id ? 'Current · ' : '') +
              'v' +
              e(p.version) +
              '</span></button>',
          )
          .join('') +
        '</div>' +
        '<h4>Start from an editable example</h4><div class="list">' +
        samples
          .map(
            ([k, name, note]) =>
              '<button type="button" class="pick" data-act="sample" data-value="' +
              k +
              '"><span>' +
              e(name) +
              '<small>' +
              e(note) +
              '</small></span>' +
              icon('plus') +
              '</button>',
          )
          .join('') +
        '</div><small>Each example opens as a fresh copy. Export preserves all scientific commands. Agent run logs stay on the local server.</small>',
    )
    $('#import').onchange = async (ev) => {
      try {
        const file = ev.target.files[0]
        if (file) this.adopt(await create(JSON.parse(await file.text())))
      } catch (e) {
        this.error(e)
      }
    }
  }
  versions() {
    const doc = this.doc
    this.modal(
      'Project history',
      (doc.marks.length
        ? '<h4>Walk through this example</h4><div class="list">' +
          doc.marks
            .map(
              (m, i) =>
                '<button class="pick" type="button" data-act="checkpoint" data-value="' +
                i +
                '"><span>' +
                e(m.title) +
                '<small>' +
                e(m.note) +
                '</small></span><span class="meta">v' +
                m.version +
                '</span></button>',
            )
            .join('') +
          '</div>'
        : '') +
        '<label class="field"><span>Inspect any saved state</span><select id="version">' +
        options(
          [...doc.state.receipts]
            .reverse()
            .map((r) => [
              r.version,
              'v' + r.version + ' · ' + r.operation + ' · ' + short(r.reason ?? r.command.id, 44),
            ]),
          this.s.version,
        ) +
        '</select></label>' +
        '<div class="actions">' +
        action('now', 'Return to present', '', 'outline-btn', 'arrow') +
        (!this.past ? action('tab', 'Review changes', 'review', 'outline-btn', 'time') : '') +
        '</div>' +
        note('Historical states are read-only. Continue from any of them as a separate project.'),
    )
  }
  async runAction(act, v, el) {
    switch (act) {
      case 'close':
        return this.dismiss()
      case 'menu':
        this.root.classList.toggle('menu-open')
        return
      case 'tab':
        return this.navigate(this.p, v, this.bet)
      case 'node':
        return this.navigate(v)
      case 'now':
        return this.snapshot(null, this.p, this.tab === 'results' ? this.bet : null)
      case 'snapshot':
        return this.snapshot(+v)
      case 'checkpoint': {
        const m = this.doc.marks[+v]
        this.tab = 'space'
        return this.snapshot(m.version, m.problem, m.bet)
      }
      case 'goto-agent':
        return this.navigate(v, 'agents')
      case 'queue-next':
        return this.nextAction(v)
      case 'block':
        return this.workBlock()
      case 'edit-block':
        return this.workBlock(this.blockDraft)
      case 'stop-block':
        await request('projects/' + this.doc.id + '/block/' + v + '/stop', {})
        this.notify('Work block stopping')
        return
      case 'versions':
        return this.versions()
      case 'fork': {
        const copy = projectTrace(this.doc, this.s.version)
        copy.name += ' · from v' + this.s.version
        return this.adopt(await create(copy), this.p, this.bet, this.tab)
      }
      case 'collapse':
        if (this.collapsed.has(v)) this.collapsed.delete(v)
        else this.collapsed.add(v)
        return this.show(false, true)
      case 'scope':
        this.scope = v
        this.collapsed.clear()
        return this.show(false, true)
      case 'projects':
        return this.library()
      case 'project':
        return this.adopt(await load(v))
      case 'sample':
        return this.adopt(await create(await data('examples/' + v), v.endsWith('-live') ? v : null))
      case 'export':
        return save(fileName(this.doc.name) + '.json', projectTrace(this.doc))
      case 'reload':
        this.doc = await load(this.doc.id)
        this.show(false, true)
        this.notify('Reloaded v' + this.doc.state.version)
        return
      case 'compare-bets':
        return this.compareBets(v)
      case 'save-report':
        return this.saveReport()
      case 'report-feedback':
        return this.navigate(v, 'intent')
      case 'lineage':
        return this.contributionMap()
      case 'lineage-intent': {
        const b = once(this.s, v, 'bet')
        this.navigate(b.problem.id, 'results', v)
        return this.contributionIntent(b)
      }
      case 'result':
        return this.openBetView(v)
      case 'open-attempts':
        return this.openBetView(this.timeline.attempts.findLast((a) => !a.settlement).bet.id)
      case 'patch':
        return this.patchView(v)
      case 'patch-save':
        return this.savePatch()
      case 'file-save':
        return this.savePatch(v)
      case 'scenario':
        return this.scenario()
      case 'save-scenario':
        return this.saveScenario()
      case 'chat':
        return this.chatSettings()
      case 'chat-download':
        return save('realizing-intent.mcp.json', this.chatConfig)
      case 'help':
        return this.guide()
      default: {
        if (this.handlePanel(act, v, el)) return
        if (await this.handleEdit(act, v, el)) return
        if (await this.handleAgent(act, v, el)) return
        if (await this.handleLab(act, v, el)) return
        throw new Error('Action unavailable')
      }
    }
  }
}
Object.assign(
  Workspace.prototype,
  transfer,
  contributions,
  review,
  views,
  edits,
  agents,
  chat,
  lab,
  localEvaluations,
  scenarios,
  comparison,
  planning,
  workbench,
)
const app = new Workspace()
app.start().catch((err) => {
  app.root.innerHTML =
    '<main class="loading"><h2>Unable to open this project</h2><p>' +
    e(err.message) +
    '</p>' +
    action('projects', 'Open another project', '', 'outline-btn') +
    '</main>'
  app.error(err)
})
