import { observed } from './observation.mjs'
import { get, once, ref, settled } from '../lib/records.mjs'
import { compareBets } from '../lib/views.mjs'
import { sourceFiles } from '../agents/context.mjs'
import { diff } from './agents.mjs'
import {
  $,
  $$,
  e,
  action,
  refBtn,
  title,
  short,
  select,
  group,
  badge,
  note,
  block,
  textOf,
} from './common.mjs'

const labels = {
  added: 'New',
  removed: 'Removed',
  changed: 'Replaced',
  reused: 'Reused',
  reverified: 'Reverified',
  role: 'New role',
  evidence: 'New evidence',
  'reused-evidence': 'Same evidence',
  incomplete: 'Incomplete',
}
const link = (b) => action('result', b.id, b.id, 'link')
export const comparison = {
  compareBets(to = null) {
    const s = this.s
    const attempts = this.timeline.attempts.filter((a) => a.outcome)
    if (attempts.length < 2) return
    const choices = attempts.map((a, i) => [
      a.bet.id,
      '#' + (i + 1) + ' · ' + short(a.bet.hypothesis, 45) + ' · ' + (a.settlement?.disposition ?? 'Open'),
    ])
    const current = attempts.find((a) => a.bet.id === to) ?? attempts.at(-1)
    const origin =
      attempts.find((a) => a.bet.id === current.bet.origin.priorBet) ??
      attempts[attempts.indexOf(current) - 1] ??
      attempts[0]
    this.modal(
      'Compare attempts',
      '<div class="pair">' +
        select('older', 'Earlier outcome', choices, origin.bet.id) +
        select('newer', 'Later outcome', choices, current.bet.id) +
        '</div><div class="stack" id="bet-comparison"></div>',
      null,
      '',
      'wide',
    )
    const update = () => {
      const l = $('[name=older]').value,
        r = $('[name=newer]').value,
        target = $('#bet-comparison')
      if (once(s, l).openedAt >= once(s, r).openedAt) {
        target.innerHTML = note('Choose two different attempts in opening order.', 'warn')
        return
      }
      const x = compareBets(s, l, r)
      const card = (bet, o) =>
        '<div class="comparison-side">' +
        link(bet) +
        ' ' +
        badge(settled(s, bet.id)?.disposition ?? 'Open') +
        observed(s, o, false, 260) +
        '<div class="actions">' +
        refBtn(bet.idea) +
        refBtn(o.candidate) +
        '</div></div>'
      const parts = (rows) =>
        rows
          .map(
            ({ delivery: d, depth }) =>
              '<div class="contribution"><div>' +
              link(once(s, d.bet)) +
              '</div>' +
              refBtn(d.result ?? ref(d)) +
              '<small>' +
              e(depth > 1 ? 'Nested · ' : '') +
              e(d.use) +
              '</small></div>',
          )
          .join('') || '—'
      const rows = x.contributions
        .map(
          (row) =>
            '<tr><td>' +
            action('node', title(s, row.child), row.child, 'link') +
            '</td><td>' +
            parts(row.before) +
            '</td><td>' +
            parts(row.after) +
            '</td><td>' +
            badge(
              labels[row.change],
              row.change === 'reused' ? 'blue' : row.change === 'reverified' ? 'good' : '',
            ) +
            '</td></tr>',
        )
        .join('')
      const edits = x.criteria
        .map(
          (row) =>
            '<div class="check-row">' +
            [row.before, row.after]
              .map((r) =>
                r
                  ? '<div class="data-row">' + refBtn(r) + '<span>' + e(get(s, r).text) + '</span></div>'
                  : '',
              )
              .join('') +
            '</div>',
        )
        .join('')
      const cited = x.feedback
        .map((j) => '<div class="check-row">' + refBtn(ref(j)) + ' ' + e(j.text) + '</div>')
        .join('')
      const before = x.before.candidate && get(s, x.before.candidate).content
      const after = x.after.candidate && get(s, x.after.candidate).content
      const first = sourceFiles(before),
        second = sourceFiles(after)
      const paths = [...new Set([...Object.keys(first), ...Object.keys(second)])]
      const changed = paths.filter((k) => first[k] !== second[k])
      const change = paths.length
        ? changed.map((k) => group(k, diff(first[k] ?? '', second[k] ?? ''), true)).join('') ||
          note('No supplied source bytes changed.')
        : diff(textOf(before), textOf(after))
      target.innerHTML =
        '<div class="pair">' +
        card(x.from, x.before) +
        card(x.to, x.after) +
        '</div>' +
        note(
          x.related
            ? 'Direct follow-up · ' + e(x.to.origin.reason)
            : 'Independent comparison. These outcomes have no direct predecessor link.',
        ) +
        (rows
          ? block(
              'What carried forward',
              '<div class="table-wrap"><table><thead><tr><th>Obligation</th><th>Earlier</th><th>Later</th><th>Contribution</th></tr></thead><tbody>' +
                rows +
                '</tbody></table></div><small>Reuse means the same output revision. Reverification renews proof on unchanged content.</small>',
            )
          : '') +
        (edits || cited ? block('Intent changes at opening', edits + cited) : '') +
        (before || after ? block('Candidate changes', change) : '')
    }
    for (const el of $$('#panel select')) el.onchange = update
    update()
  },
  practiceTrail() {
    if (!this.doc.exercise || this.s.bindings[this.p].parent) return ''
    const s = this.s
    const rows = this.timeline.attempts
      .filter((a) => a.outcome)
      .map(({ bet, outcome: o }, i) => {
        let reply = null,
          check = null
        for (const k of o.evidence) {
          try {
            const data = JSON.parse(once(s, k, 'evidence').content.text)
            reply = data.practice?.reply ?? data.reply ?? reply
            check = data.check ?? check
          } catch {}
        }
        const info = reply?.confirmed
          ? 'Confirmed'
          : reply
            ? 'Mismatch · ' + reply.errors.join(', ')
            : 'No HTTP review'
        const labels =
          bet.feedback
            .map((f) => once(s, f, 'judgment'))
            .map((j) => refBtn(ref(j), short(j.text, 96)))
            .join(' ') || 'Initial submission'
        return (
          '<tr><td>' +
          action('result', i ? 'Practice ' + i : 'Original', bet.id, 'link') +
          '<br>' +
          refBtn(o.candidate) +
          '</td><td>' +
          labels +
          '</td><td>' +
          e(check?.status ?? '—') +
          '</td><td>' +
          badge(info, reply?.confirmed ? 'good' : 'warn') +
          '</td></tr>'
        )
      })
      .join('')
    return block(
      'Practice history',
      '<div class="table-wrap"><table><thead><tr><th>Attempt</th><th>Feedback used</th><th>Local check</th><th>HTTP reply</th></tr></thead><tbody>' +
        rows +
        '</tbody></table></div>' +
        '<small>The first row comes from the scored trial. All later rows use separate practice reviews. A local check can pass while the complete HTTP behavior still fails.</small>',
      this.timeline.attempts.filter((a) => a.outcome).length > 1
        ? action('compare-bets', 'Compare code', '', 'outline-btn', 'compare')
        : '',
    )
  },
}
