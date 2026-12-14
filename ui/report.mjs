import { reviewReport } from '../lib/report.mjs'
import { key } from '../lib/records.mjs'
import { readRuns } from './storage.mjs'
import { stages } from './work.mjs'
import {
  $,
  action,
  badge,
  block,
  e,
  emptyBox,
  fileName,
  fmt,
  group,
  refBtn,
  save,
  select,
  short,
  tone,
} from './common.mjs'

const labels = {
  accept: 'Accepted',
  reverify: 'Reverified',
  reject: 'Rejected',
  supersede: 'Superseded',
  unresolved: 'Unresolved',
  'complete-investigation': 'Answered',
}
const statuses = { empty: 'No output', imported: 'Imported', applicable: 'Applicable', stale: 'Needs review' }
const count = (n, noun) => fmt(n) + ' ' + noun + (n === 1 ? '' : 's')
function scopeCard(p) {
  const diff = (label, from, to) =>
    '<div class="brief-diff"><small>' +
    label +
    '</small>' +
    (from ? '<del>' + e(from) + '</del>' : '') +
    (to ? '<ins>' + e(to) + '</ins>' : '') +
    '</div>'
  return (
    (p.objective ? diff('Objective', p.objective.before, p.objective.after) : '') +
    p.criteria
      .map((row) =>
        diff(
          row.before ? (row.after ? 'Revised criterion' : 'Removed criterion') : 'New criterion',
          row.before?.text,
          row.after?.text,
        ),
      )
      .join('') +
    (p.selection
      ? '<div class="actions"><small>Idea</small>' +
        refBtn(p.selection.before) +
        ' → ' +
        refBtn(p.selection.after) +
        '</div>'
      : '')
  )
}
function currentRow(p) {
  const before = p.before.head,
    after = p.after.head
  const label = p.retained
    ? badge('Still applicable', 'good')
    : badge(statuses[p.after.status], tone(p.after.status))
  return (
    '<div class="brief-row"><div class="section-head">' +
    action('node', p.title, p.problem, 'link', 'tree') +
    label +
    '</div>' +
    '<div class="actions">' +
    (key(before) !== key(after) ? refBtn(before) + ' → ' : '') +
    refBtn(after) +
    (p.after.bet ? action('result', 'Results', p.after.bet, 'link', 'result') : '') +
    (!p.selected ? badge('Outside selected Idea') : '') +
    '</div>' +
    (p.after.reason
      ? '<p>' +
        e(p.after.reason) +
        '</p><div class="actions">' +
        p.after.path.map((r) => refBtn(r)).join(' → ') +
        '</div>'
      : '') +
    scopeCard(p) +
    '</div>'
  )
}
function view(r) {
  const title = new Map(r.problems.map((p) => [p.problem, p.title]))
  const delta = r.decisions
  const metrics = [
    [delta.filter((x) => x.disposition === 'accept').length, 'Advances'],
    [delta.filter((x) => x.disposition === 'reverify').length, 'Reverifications'],
    [r.reused.length, 'Reuses'],
    [r.problems.filter((x) => x.after.status === 'stale').length, 'Stale now'],
  ]
  const decision = delta
    .map(
      (x) =>
        '<div class="data-row"><div>' +
        action('result', title.get(x.problem), x.bet, 'link') +
        ' ' +
        badge(labels[x.disposition], tone(x.disposition)) +
        '<small>' +
        e(x.bet) +
        ' · ' +
        count(x.judgments, 'judgment') +
        '</small></div>' +
        action('snapshot', 'v' + x.version, x.version, 'ref') +
        '</div>',
    )
    .join('')
  const reused = r.reused
    .map(
      (x) =>
        '<div class="brief-row"><b>' +
        e(title.get(x.child)) +
        '</b><div class="actions">' +
        refBtn(x.result) +
        action('result', 'Source', x.producedBy, 'link', 'result') +
        '</div><div class="actions">Used by ' +
        action('result', x.earlier, x.earlier, 'link') +
        ' and ' +
        action('result', x.bet, x.bet, 'link') +
        '</div></div>',
    )
    .join('')
  const tasks = r.problems
    .filter((x) => r.attention.includes(x.problem))
    .map(
      (x) =>
        '<div class="data-row">' +
        action('node', x.title, x.problem, 'link') +
        badge(stages[x.stage][0], stages[x.stage][2]) +
        '</div>',
    )
    .join('')
  const issue = (x) =>
    '<div class="brief-row"><div class="section-head">' +
    action('report-feedback', title.get(x.problem) ?? x.id, x.problem ?? r.root, 'link', 'note') +
    badge(x.open ? 'Open' : x.decision, x.open ? 'warn' : 'good') +
    '</div><p>' +
    e(x.text) +
    '</p><div class="actions">' +
    refBtn(x.subject) +
    x.corrections.map((b) => action('result', b, b, 'link')).join('') +
    '</div></div>'
  const open = r.issues.filter((x) => x.open),
    closed = r.issues.filter((x) => !x.open)
  const attempts = r.openBets
    .map(
      (x) =>
        '<div class="data-row">' +
        action('result', x.id, x.id, 'link') +
        badge(x.recorded ? 'Observed' : 'Awaiting outcome') +
        (x.selected ? '' : badge('Outside selection')) +
        '</div>',
    )
    .join('')
  const a = r.assignments
  const rows = a.rows
    .map(
      (x) =>
        '<div class="brief-row"><div class="section-head">' +
        action('other-job', title.get(x.problem) ?? x.problem, x.id, 'link', 'agent') +
        badge(x.status, tone(x.status)) +
        '</div><small>' +
        e(x.mode) +
        ' · v' +
        x.version +
        ' · ' +
        fmt(x.tokens) +
        ' reported tokens</small><div class="actions">' +
        (x.check ? badge('Check · ' + x.check, x.check === 'passed' ? 'good' : 'warn') : '') +
        (x.practice !== null
          ? badge(x.practice ? 'HTTP confirmed' : 'HTTP mismatch', x.practice ? 'good' : 'warn')
          : '') +
        (x.reviewer ? badge('Reviewer · ' + x.reviewer, tone(x.reviewer)) : '') +
        '</div></div>',
    )
    .join('')
  return (
    '<div class="overview">' +
    metrics.map(([n, label]) => '<div><strong>' + n + '</strong><span>' + label + '</span></div>').join('') +
    '</div>' +
    '<div class="columns"><div class="stack">' +
    block('What changed', r.problems.map(currentRow).join(''), badge('v' + r.since + ' → v' + r.version)) +
    (reused ? block('What carried forward', reused) : '') +
    block('Decisions in this period', decision || emptyBox('No settlements during this period.')) +
    (closed.length ? block('Closed feedback', closed.map(issue).join('')) : '') +
    '</div><div class="stack side-stack">' +
    block(
      'Needs attention now',
      (tasks + open.map(issue).join('') || emptyBox('No flagged decisions or open feedback.')) +
        (attempts ? group('All open Bets · ' + r.openBets.length, attempts) : ''),
      action('tab', 'Work queue', 'queue', 'link', 'arrow'),
    ) +
    block(
      'Project assignments',
      rows
        ? '<div><h3>' +
            count(a.rows.length, 'run') +
            ' · ' +
            fmt(a.tokens) +
            ' tokens</h3><small>Project total from available logs. Independent of the selected version range.</small></div>' +
            (a.incomplete ? badge(count(a.incomplete, 'incomplete meter'), 'warn') : '') +
            '<p>' +
            (a.checked
              ? a.passed + ' of ' + a.checked + ' reported final checks passed.'
              : 'No final check was reported.') +
            ' Each run shows its latest candidate. Only an explicit decision can advance a version.</p>' +
            rows
        : emptyBox('No assignment logs in this project.'),
    ) +
    '</div></div>'
  )
}

export const review = {
  review() {
    return (
      '<div class="kicker">Project review</div><div class="heading"><div><h1>' +
      e(this.doc.name) +
      '</h1><p class="objective">Compare the saved requirements and results at two points in the project.</p></div><div class="actions">' +
      action('reload', 'Refresh', '', 'outline-btn', 'reset') +
      '</div></div><div id="review-report" class="stack"><p>Reading saved decisions…</p></div>'
    )
  },
  async refreshReview() {
    const generation = this.renderId
    const jobs = await readRuns(this.doc)
    if (this.renderId !== generation || !$('#review-report')) return
    this.jobs = jobs
    const r = (this.report = reviewReport(this.s, this.since, jobs))
    const marked = new Map(this.doc.marks.map((x) => [x.version, x.title]))
    const choices = [
      ['0', 'Before the first edit'],
      ...this.s.receipts.map((x) => [
        x.version,
        'v' + x.version + ' · ' + short(marked.get(x.version) ?? x.operation, 56),
      ]),
    ]
    $('#review-report').innerHTML =
      '<div class="brief-choices">' +
      select('review-since', 'Since project version', choices, r.since) +
      '<div class="actions">' +
      (r.since ? action('snapshot', 'Inspect v' + r.since, r.since, 'outline-btn', 'time') : '') +
      action('save-report', 'Save Markdown', '', 'outline-btn', 'downfile') +
      '</div></div>' +
      view(r)
    $('[name=review-since]').onchange = (ev) => {
      this.since = +ev.target.value
      this.show(true, true)
    }
  },
  saveReport() {
    save(
      fileName(this.doc.name) + '-v' + this.report.version + '.md',
      markdown(this.doc.name, this.report),
      'text/markdown',
    )
  },
}

// Escape Markdown punctuation in user-entered text, including leading
// block markers and embedded links. IDs use the reducer's restricted grammar.
function md(value) {
  return String(value)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\\`*_[\]<>|&~]/g, (c) => '\\' + c)
    .replace(/^([#>+-])/, '\\$1')
    .replace(/^(\d+)\./, '$1\\.')
}
export function markdown(name, r) {
  const out = [
    '# ' + md(name),
    '',
    'Project review from v' + r.since + ' to v' + r.version + '.',
    '',
    '## Current results',
    '',
  ]
  const titles = new Map(r.problems.map((p) => [p.problem, md(p.title)]))
  for (const p of r.problems) {
    out.push(
      '### ' + md(p.title),
      '',
      key(p.before.head) +
        ' → ' +
        key(p.after.head) +
        ' · ' +
        (p.retained ? 'Still applicable' : statuses[p.after.status]),
      '',
    )
    if (p.after.reason) out.push(md(p.after.reason), '', p.after.path.map(key).join(' → '), '')
    if (p.objective)
      out.push('Objective · ' + md(p.objective.before ?? '∅') + ' → ' + md(p.objective.after), '')
    for (const c of p.criteria)
      out.push('Criterion · ' + md(c.before?.text ?? '∅') + ' → ' + md(c.after?.text ?? '∅'), '')
    if (p.selection) out.push('Idea · ' + key(p.selection.before) + ' → ' + key(p.selection.after), '')
  }
  out.push('## Decisions in this period', '')
  if (!r.decisions.length) out.push('No settlements.')
  for (const d of r.decisions)
    out.push(
      '- v' +
        d.version +
        ' · ' +
        titles.get(d.problem) +
        ' · ' +
        d.bet +
        ' · ' +
        labels[d.disposition] +
        ' · ' +
        count(d.judgments, 'judgment'),
    )
  if (r.reused.length) {
    out.push('', '## Reused results', '')
    for (const x of r.reused)
      out.push(
        '- ' +
          titles.get(x.child) +
          ' · ' +
          key(x.result) +
          ' from ' +
          x.producedBy +
          ' contributed to ' +
          x.earlier +
          ' and ' +
          x.bet,
      )
  }
  out.push('', '## Current work', '')
  for (const p of r.problems)
    out.push(
      '- ' +
        titles.get(p.problem) +
        ' · ' +
        (p.stage ? stages[p.stage][0] : 'Outside the selected reduction'),
    )
  for (const x of r.openBets)
    out.push('- Open Bet · ' + x.id + ' · ' + (x.recorded ? 'Observed' : 'Awaiting outcome'))
  if (r.issues.length) {
    out.push('', '## Open feedback and decisions in this period', '')
    for (const x of r.issues)
      out.push(
        '- ' +
          key(x.subject) +
          ' · ' +
          (x.open ? 'Open' : x.decision) +
          ' · ' +
          md(x.text) +
          (x.corrections.length ? ' · ' + x.corrections.join(', ') : ''),
      )
  }
  const a = r.assignments
  out.push(
    '',
    '## Available assignment logs for the whole project',
    '',
    count(a.rows.length, 'run') +
      ' · ' +
      fmt(a.tokens) +
      ' reported tokens · ' +
      count(a.incomplete, 'incomplete meter') +
      '.',
    '',
    'Only the latest proposal per run is shown. A passed check leaves acceptance to the operator.',
    '',
  )
  for (const j of a.rows)
    out.push(
      '- ' +
        j.id +
        ' · ' +
        j.mode +
        ' · v' +
        j.version +
        ' · ' +
        j.status +
        ' · ' +
        fmt(j.tokens) +
        ' tokens' +
        (j.check ? ' · check ' + md(j.check) : '') +
        (j.reviewer ? ' · reviewer ' + md(j.reviewer) : '') +
        (j.practice === null ? '' : j.practice ? ' · HTTP confirmed' : ' · HTTP mismatch'),
    )
  return out.join('\n') + '\n'
}
