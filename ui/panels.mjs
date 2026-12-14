import { observed as renderObservation } from './observation.mjs'
import {
  all,
  current,
  get,
  key,
  once,
  parse,
  ref,
  same,
  selection,
  settled,
  outcome,
} from '../lib/records.mjs'
import { compareIdeas, feedback, owner, history, results, betRealization, relation } from '../lib/views.mjs'
import { betContext } from '../lib/validity.mjs'
import { can } from '../lib/core.mjs'
import {
  $,
  $$,
  e,
  uid,
  action,
  icon,
  refBtn,
  title,
  short,
  options,
  select,
  group,
  badge,
  note,
  pre,
  block,
  stateBadge,
  emptyBox,
  tone,
  previewContent,
  textOf,
} from './common.mjs'

export function countLabel(n, label, labelPlural = label + 's') {
  return n + ' ' + (n === 1 ? label : labelPlural)
}
export const linkBet = (id) => action('result', id, id, 'link')
const status = (d) =>
  badge(
    {
      accept: 'Accepted',
      reject: 'Rejected',
      reverify: 'Reverified',
      'complete-investigation': 'Answered',
      supersede: 'Superseded',
      unresolved: 'Unresolved',
    }[d] || 'Open',
    tone(d),
  )
const item = (name, val) => '<div class="data-row"><span>' + e(name) + '</span><div>' + val + '</div></div>'
const when = (x) => (x ? '<small>' + e(x) + '</small>' : '')
const tags = (rows, fn) => '<div class="actions">' + rows.map(fn).join('') + '</div>'
function requirement(x) {
  return '<div class="rule-row"><p>' + e(x.text) + '</p>' + refBtn(ref(x)) + '</div>'
}
function headStatus(app, r) {
  if (!r) return ''
  const v = app.valid.evaluate(r)
  return v.ok ? '' : note('<b>' + e(v.reason) + '</b>' + tags(v.path, (r) => refBtn(r)), 'warn')
}
function childCard(app, p, isEvidence = false) {
  const s = app.s,
    h = s.heads[p],
    stat = h && app.valid.evaluate(h),
    child = selection(s, p)
  const row = app.timeline.versions.at(-1),
    product = row?.bet ? outcome(s, row.bet) : null
  const r = product?.usedReturns.map((k) => once(s, k, 'return')).find((r) => r.child === p)
  const old =
    r && r.result && same(h, r.result) && app.stats.reused.some((x) => x.bet === row.bet && x.child === p)
  const reverified = h && get(s, h).producer && settled(s, get(s, h).producer.id)?.disposition === 'reverify'
  const tone = old ? 'blue' : stat?.ok ? 'good' : h ? 'warn' : isEvidence ? 'purple' : ''
  const description = !stat?.ok
    ? h
      ? 'Needs review'
      : isEvidence
        ? 'Study'
        : 'Open'
    : old
      ? 'Reused'
      : reverified
        ? 'Reverified'
        : 'Applicable'
  const attempts = all(s, 'bet').filter((b) => b.problem.id === p).length
  return (
    '<button class="child-tile" data-act="node" data-value="' +
    e(p) +
    '"><span class="tile-top"><span class="node-symbol ' +
    tone +
    '">' +
    icon(isEvidence ? 'proof' : old ? 'link' : child.parts.length ? 'space' : 'layers', 18) +
    '</span>' +
    icon('side', 15) +
    '</span><strong>' +
    e(title(s, p)) +
    '</strong><span class="child-sub">' +
    e(short(child.hypothesis, 65)) +
    '</span><span class="tile-bottom">' +
    badge(description, tone) +
    '<span class="meta">' +
    countLabel(attempts, 'Bet') +
    '</span></span></button>'
  )
}

export const views = {
  runOrigin(o) {
    const x = o?.source
    if (!x) return ''
    const warning = x.status !== 'ready' || x.late
    return note(
      '<div class="actions">' +
        badge('Agent · ' + x.status, warning ? 'warn' : 'good') +
        (x.late ? badge('Late · history only', 'warn') : '') +
        '<small>' +
        e(x.run) +
        ' · v' +
        x.version +
        (x.turn ? ' · turn ' + x.turn : '') +
        '</small>' +
        (this.enabled || this.doc.demo
          ? this.cta('source-job', 'Inspect run', x.run, 'quiet', 'agent')
          : '') +
        '</div>' +
        (x.late
          ? 'A replacement Bet is required.'
          : warning
            ? 'Inspect interrupted work and check evidence before judging.'
            : ''),
      warning ? 'warn' : '',
    )
  },
  changedBet(b, compact = false) {
    if (settled(this.s, b.id)) return ''
    const { ok, problems } = betContext(this.s, b, this.valid)
    if (ok) return ''
    return note(
      '<strong>Bet context changed</strong> · ' +
        e(problems.join(' · ')) +
        '<div class="actions">' +
        (compact
          ? linkBet(b.id)
          : this.cta('replace-bet', 'Open replacement Bet', b.id, 'outline-btn', 'plus') +
            (!outcome(this.s, b.id)
              ? this.cta('stop-attempt', 'Supersede without a candidate', b.id, 'quiet')
              : '')) +
        '</div>',
      'warn',
    )
  },
  space() {
    const s = this.s,
      p = this.p,
      f = this.problem,
      h = this.h,
      head = this.head
    const choices = Object.values(s.current)
      .map((r) => get(s, r))
      .filter((x) => x.type === 'idea' && x.problem === p)
    const old = this.timeline.versions.filter((v) => v.bet).at(-2)
    const observed = head ? get(s, head) : null
    const currentBet = observed?.producer?.id
    const hidden = Object.values(s.bindings).filter((b) => b.parent === p && relation(s, b.id) === 'inactive')
    const links =
      '<div class="actions">' +
      (all(s, 'idea').filter((i) => i.problem === p).length > 1
        ? action('compare', 'Compare', '', 'quiet', 'compare')
        : '') +
      this.cta('idea', 'New Idea', '', 'outline-btn', 'plus') +
      '</div>'
    const selector =
      '<div class="choice"><div class="section-head"><div class="kicker">' +
      badge('OR', 'purple') +
      ' Selected Idea</div>' +
      refBtn(ref(h)) +
      '</div><h2>' +
      e(h.hypothesis) +
      '</h2><div class="actions">' +
      (choices.length > 1
        ? action('alternatives', countLabel(choices.length - 1, 'alternative'), '', 'paper', 'layers')
        : '') +
      this.cta('revise-idea', 'Edit reduction', '', 'paper', 'edit') +
      this.cta('part', 'Add child', '', 'paper', 'plus') +
      '</div></div>'
    const branches = h.parts.length
      ? '<div class="branches"><div class="relation-label">' +
        badge('AND', 'blue') +
        'Required parts<span class="meta">' +
        h.parts.length +
        '</span></div><div class="tiles">' +
        h.parts.map((child) => childCard(this, child)).join('') +
        '</div></div>'
      : ''
    const evidence = h.investigations.length
      ? '<div class="branches study"><div class="relation-label">' +
        badge('Evidence', 'purple') +
        'Investigations</div><div class="tiles">' +
        h.investigations.map((child) => childCard(this, child, true)).join('') +
        '</div></div>'
      : ''
    const footer =
      !branches && !evidence
        ? emptyBox(
            'This Idea can be tested directly. Add a child only if a part or question deserves its own history.',
            this.cta('bet', 'Design a Bet', '', 'outline-btn', 'plus'),
          )
        : ''
    const folded = hidden.length
      ? group(
          countLabel(hidden.length, 'other owned Problem'),
          hidden.map((b) => action('node', title(s, b.id), b.id, 'link')).join(''),
        )
      : ''
    const side = block(
      'Current output',
      head
        ? headStatus(this, head) +
            '<div class="output-line"><div><strong>Version ' +
            head.rev +
            '</strong>' +
            when(currentBet ? 'From ' + currentBet : 'Imported baseline') +
            '</div>' +
            refBtn(head) +
            '</div>' +
            (currentBet
              ? '<div class="quote">' +
                renderObservation(s, outcome(s, currentBet), false, 190) +
                '</div>' +
                action('result', 'Inspect Results Sheet', currentBet, 'link', 'arrow')
              : '')
        : emptyBox('No accepted version yet.', this.cta('bet', 'Design a Bet', '', 'link', 'plus')),
    )
    const progress = block(
      'How work compounds',
      '<div class="counts"><div><b>' +
        this.stats.improvements +
        '</b><span>Advances</span></div><div><b>' +
        this.stats.attempts +
        '</b><span>Attempts</span></div><div><b>' +
        this.stats.reused.length +
        '</b><span>Reuses</span></div></div>' +
        (this.stats.reassessments
          ? '<p>' +
            countLabel(this.stats.reassessments, 'reassessment') +
            ' renewed the proof without increasing the number of advances.</p>'
          : '') +
        (old && currentBet
          ? '<div class="lineage-mini">' +
            action('result', 'v' + old.after.rev, old.bet, 'version-pill') +
            '<span class="dashed"></span>' +
            icon('arrow') +
            action('result', 'v' + head.rev, currentBet, 'version-pill solid') +
            '</div>'
          : '') +
        (this.stats.reused.length
          ? '<p>' +
            e([...new Set(this.stats.reused.map((row) => title(s, row.child)))].join(', ')) +
            ' contributed the same output to multiple versions.</p>'
          : '') +
        (this.timeline.attempts.some((a) => a.outcome)
          ? action('lineage', 'Trace contributions', '', 'link', 'space')
          : '') +
        (this.timeline.attempts.filter((a) => a.outcome).length > 1
          ? action('compare-bets', 'Compare attempts', currentBet ?? '', 'link', 'compare')
          : '') +
        action('tab', 'See temporal history', 'time', 'link', 'time') +
        action('scenario', 'Model repair costs', '', 'link', 'proof'),
    )
    const doc = this.doc
    const tour =
      doc.marks.length && s.bindings[p].parent
        ? '<button data-act="versions" class="tour">' +
          icon('book', 19) +
          '<span><b>Walk through this example</b><small>' +
          countLabel(doc.marks.length, 'saved checkpoint') +
          '</small></span>' +
          icon('side') +
          '</button>'
        : ''
    return (
      '<div class="columns"><div class="stack">' +
      this.practiceTrail() +
      block('Spatial reduction', selector + branches + evidence + footer + folded, links, 'reduction') +
      block(
        'What must hold',
        f.criteria.map((k) => requirement(current(s, k))).join(''),
        this.cta('formulation', 'Edit intent', '', 'quiet', 'edit'),
      ) +
      this.membership() +
      '</div><div class="stack side-stack">' +
      side +
      progress +
      tour +
      '</div></div>'
    )
  },
  membership() {
    const s = this.s,
      p = this.p,
      b = s.bindings[p]
    if (!b.parent) return ''
    const actions = this.editing
      ? '<div class="actions">' +
        (s.essential[p]
          ? action('essential', 'Demote to local', 'no', 'quiet')
          : (b.retention === 'trial'
              ? action('retain', 'Retain locally', 'retained', 'outline-btn')
              : action('retain', 'Make trial', 'trial', 'quiet')) +
            (b.retention === 'retained' && s.essential[b.parent] && relation(s, p) === 'part'
              ? action('essential', 'Admit to Science Tree', 'yes', 'outline-btn')
              : '') +
            (relation(s, p) === 'inactive' ? action('retain', 'Archive', 'archived', 'quiet') : '')) +
        action('route', 'Edit destination', '', 'quiet', 'edit') +
        '</div>'
      : ''
    return block(
      'Ownership & return route',
      item('Owner', action('node', title(s, b.parent), b.parent, 'link')) +
        item('Relation', badge(relation(s, p))) +
        item('Return to', refBtn(s.current[b.returnTo.anchor])) +
        item('Scope', badge(s.essential[p] ? 'Essential' : b.retention)) +
        actions,
    )
  },
  time() {
    const s = this.s,
      t = this.timeline
    const chain = t.versions
      .map(
        (v) =>
          '<div class="history-row"><div class="dot"></div><div><div class="actions">' +
          refBtn(v.after) +
          badge(
            v.kind === 'accept' ? 'Advance' : v.kind === 'import' ? 'Baseline' : 'Reverified',
            tone(v.kind),
          ) +
          stateBadge(v.status) +
          '</div><small>' +
          e(v.reason) +
          '</small>' +
          (v.bet ? linkBet(v.bet) : '') +
          '</div></div>',
      )
      .join('')
    const attempts = [...t.attempts]
      .reverse()
      .map(({ bet: b, outcome: o, settlement: x, contributions }) => {
        const prior = b.origin.priorBet
        const next = t.attempts.filter((y) => y.bet.origin.priorBet === b.id)
        return (
          '<article class="attempt"><div class="section-head"><span class="actions">' +
          badge('v' + b.openedAt) +
          linkBet(b.id) +
          '</span>' +
          status(x?.disposition) +
          '</div>' +
          this.changedBet(b, true) +
          '<h3>' +
          e(b.hypothesis) +
          '</h3>' +
          (o ? renderObservation(s, o) : '<p>Awaiting an outcome</p>') +
          item('Origin', prior ? 'Follow-up to ' + linkBet(prior) : badge(b.origin.kind)) +
          (b.origin.reason ? '<small>' + e(b.origin.reason) + '</small>' : '') +
          item('Idea', refBtn(b.idea)) +
          item('Baseline', refBtn(b.baseline)) +
          (next.length
            ? item(
                'Branches',
                tags(next, (x) => linkBet(x.bet.id)),
              )
            : '') +
          (contributions?.length
            ? item(
                'Used',
                tags(contributions, (r) => linkBet(r.bet)),
              )
            : '') +
          '<div class="actions footbar">' +
          action('result', 'Results', b.id, 'outline-btn', 'result') +
          action('opened', 'Opening state', b.id, 'quiet', 'time') +
          this.cta('follow', 'Follow up', b.id, 'quiet', 'plus') +
          '</div></article>'
        )
      })
      .join('')
    const changes = [...t.events]
      .reverse()
      .map(
        (r) =>
          '<div class="journal"><span>' +
          action('snapshot', 'v' + r.version, r.version, 'ref') +
          '</span><div><strong>' +
          e(r.operation) +
          '</strong><small>' +
          e(r.reason) +
          '</small>' +
          tags(r.created, (x) => refBtn(x)) +
          (r.basis.length ? 'Basis' + tags(r.basis, (x) => refBtn(x)) : '') +
          '</div></div>',
      )
      .join('')
    const tools = t.attempts.some((a) => a.outcome)
      ? '<div class="actions">' +
        action('lineage', 'Trace contributions', '', 'outline-btn', 'space') +
        (t.attempts.filter((a) => a.outcome).length > 1
          ? action('compare-bets', 'Compare attempts', '', 'outline-btn', 'compare')
          : '') +
        '</div>'
      : ''
    return (
      '<div class="columns"><div class="stack">' +
      this.practiceTrail() +
      tools +
      block(
        'Attempts · ' + t.attempts.length,
        attempts || emptyBox('No Bets here yet.', this.cta('bet', 'New Bet', '', 'outline-btn')),
        this.cta('bet', 'New Bet', '', 'outline-btn', 'plus'),
      ) +
      '</div><div class="stack side-stack">' +
      block('Committed versions', chain || emptyBox('No material advance yet.')) +
      block(
        'Idea selections',
        t.selections
          .map(
            (row) =>
              '<div class="history-row"><div class="dot"></div><div>' +
              refBtn(row.after) +
              when(row.reason) +
              action('snapshot', 'At v' + row.version, row.version, 'link') +
              '</div></div>',
          )
          .join(''),
        action('compare', 'Compare', '', 'link'),
      ) +
      block('Change journal', group('All ' + t.events.length + ' entries', changes)) +
      '</div></div>'
    )
  },
  results() {
    const s = this.s,
      active = this.attempt
    if (!active)
      return emptyBox(
        'Design a Bet to compare a prediction with its outcome.',
        this.cta('bet', 'New Bet', '', 'primary', 'plus'),
      )
    const b = active.bet,
      r = results(s, b.id),
      o = r.outcome,
      sx = r.settlement
    const real = betRealization(s, b.id),
      plan = real.planned.nodes
    const top =
      '<div class="section-head result-select"><label><span>Bet</span><select id="bet-select" aria-label="Selected Bet">' +
      options(
        [...this.timeline.attempts]
          .reverse()
          .map((a) => [a.bet.id, short(a.bet.id + ' · ' + a.bet.hypothesis, 90)]),
        b.id,
      ) +
      '</select></label>' +
      status(sx?.disposition) +
      '</div>'
    const blocked = this.changedBet(b)
    const details = block(
      'Results Sheet',
      blocked +
        this.runOrigin(o) +
        '<div class="pair"><div><h4>Predicted</h4><p>' +
        e(b.hypothesis) +
        '</p><small>' +
        e(b.procedure) +
        '</small></div><div><h4>Observed</h4>' +
        renderObservation(s, o, true) +
        (o?.candidate ? refBtn(o.candidate) : '') +
        '</div></div>' +
        r.checks
          .map(
            (q) =>
              '<div class="check-row"><div class="section-head"><strong>' +
              e(q.expectation) +
              '</strong>' +
              badge(q.judgment?.verdict ?? 'Unchecked', tone(q.judgment?.verdict)) +
              '</div><small>' +
              e(q.method) +
              '</small>' +
              '<div class="actions">' +
              (q.integration ? badge('Integration', 'blue') : '') +
              (q.criterion ? refBtn(q.criterion) : '') +
              (q.judgment ? refBtn(ref(q.judgment)) : '') +
              (o
                ? this.cta(
                    'judge',
                    q.judgment ? 'Correct verdict' : 'Judge check',
                    q.id,
                    'outline-btn',
                    'check',
                  )
                : '') +
              '</div>' +
              (q.judgment
                ? '<p>' +
                  e(q.judgment.reason) +
                  '</p>' +
                  (!q.applicable.ok ? note(e(q.applicable.reason), 'warn') : '') +
                  tags(q.judgment.evidence, (k) => refBtn({ id: k, rev: 1 })) +
                  (q.history.length > 1
                    ? group(
                        'Verdict history',
                        q.history
                          .map((x) => '<p>' + refBtn(ref(x)) + ' ' + e(x.verdict + ' · ' + x.reason) + '</p>')
                          .join(''),
                      )
                    : '')
                : '') +
              '</div>',
          )
          .join('') +
        (o
          ? group(
              'Observed evidence · ' + r.evidence.length,
              r.evidence
                .map(
                  (x) =>
                    '<div>' + refBtn(ref(x)) + ' ' + e(x.description) + previewContent(x.content) + '</div>',
                )
                .join('') + (o.document ? previewContent(o.document) : ''),
            )
          : '') +
        (r.candidate
          ? this.canDownload(r.candidate) +
            group(
              'Candidate · ' + key(o.candidate),
              previewContent(r.candidate.content) + tags(r.candidate.needs, (n) => refBtn(n.ref)),
            )
          : '') +
        (o?.spent
          ? item(
              'Recorded use',
              e((o.spent.work ?? '—') + ' work · ' + (o.spent.reviews ?? '—') + ' reviews'),
            )
          : '') +
        (sx
          ? note(
              '<strong>' + e(sx.disposition) + '</strong> · ' + e(sx.reason) + ' ' + refBtn(ref(sx)),
              tone(sx.disposition),
            )
          : '') +
        (sx && ['accept', 'reverify'].includes(sx.disposition) ? headStatus(this, o.candidate) : '') +
        '<div class="actions footbar">' +
        (!o && !sx
          ? this.cta(
              'outcome',
              blocked ? 'Record historical outcome' : 'Record outcome',
              b.id,
              'primary',
              'plus',
            ) + (blocked ? '' : this.cta('assign', 'Assign coding work', b.id, 'outline-btn', 'agent'))
          : !sx
            ? this.cta('settle', 'Settle Bet', b.id, 'primary', 'check') +
              this.cta('agent-review', 'Ask a reviewer', b.id, 'outline-btn', 'agent')
            : (s.bindings[this.p].parent
                ? this.cta('return', 'Return result', b.id, 'primary', 'arrow')
                : '') + this.cta('follow', 'Follow up', b.id, 'outline-btn', 'plus')) +
        this.cta('feedback-ref', 'Give feedback', key(b), 'quiet', 'note') +
        '</div>',
    )
    const left = plan
      .slice(1)
      .map(
        (n) =>
          '<div class="derivation" style="--level:' +
          (n.depth - 1) +
          '">' +
          badge(n.relation === 'part' ? 'AND' : 'Evidence') +
          '<div><strong>' +
          e(n.formulation.title) +
          '</strong>' +
          refBtn(n.selection) +
          '</div></div>',
      )
      .join('')
    const actual = real.nodes[b.id].contributions
    const trace = (bid, depth = 0) =>
      (real.nodes[bid].contributions || [])
        .map((c) => {
          const d = c.delivery
          return (
            '<div class="derivation" style="--level:' +
            depth +
            '"><div>' +
            badge(
              c.reused ? 'Reused' : d.use === 'part' ? 'Part' : 'Evidence',
              c.reused ? 'blue' : d.use === 'part' ? 'good' : 'purple',
            ) +
            '</div><div>' +
            action('node', title(s, d.child), d.child, 'link') +
            '<div>' +
            linkBet(d.bet) +
            ' ' +
            refBtn(ref(d)) +
            '</div>' +
            (d.result ? refBtn(d.result) : '') +
            (!c.status.ok ? '<small>' + e(c.status.reason) + '</small>' : '') +
            '</div></div>' +
            trace(d.bet, depth + 1)
          )
        })
        .join('')
    const comparison = block(
      'Planned and actual',
      '<div class="pair"><div><h4>At opening · v' +
        b.openedAt +
        '</h4>' +
        (left || '<p>Direct work</p>') +
        '</div><div><h4>Exact contributions</h4>' +
        (actual ? trace(b.id) || '<p>No Returns used</p>' : '<p>Waiting for an outcome</p>') +
        '</div></div>' +
        (real.nodes[b.id].intended.length
          ? item(
              'Intended',
              tags(real.nodes[b.id].intended, (k) => linkBet(k)),
            )
          : '') +
        (r.deviations.length
          ? group(
              'Plan deviations · ' + r.deviations.length,
              r.deviations.map((d) => badge(d.kind, 'warn') + pre(d)).join(''),
            )
          : '') +
        (o?.actualSteps.length ? group('Realized steps', pre(o.actualSteps)) : ''),
      action('opened', 'View opening state', b.id, 'quiet', 'time'),
    )
    const links = block(
      'Pinned context',
      item('Purpose', badge(b.purpose)) +
        item('Formulation', refBtn(b.problem)) +
        item('Idea', refBtn(b.idea)) +
        item('Baseline', refBtn(b.baseline)) +
        item('Origin', b.origin.priorBet ? linkBet(b.origin.priorBet) : badge(b.origin.kind)) +
        when(b.origin.reason) +
        (b.forParentBet ? item('For parent', linkBet(b.forParentBet)) : '') +
        (b.feedback.length
          ? item(
              'Feedback',
              tags(b.feedback, (k) => refBtn({ id: k, rev: 1 })),
            )
          : '') +
        (b.basis.length
          ? item(
              'Basis',
              tags(b.basis, (x) => refBtn(x)),
            )
          : '') +
        (b.inputs.length
          ? item(
              'Inputs',
              tags(b.inputs, (n) => refBtn(n.ref)),
            )
          : '') +
        (b.plannedSteps.length
          ? item(
              'Plan steps',
              tags(b.plannedSteps, (x) => refBtn(x)),
            )
          : '') +
        (b.allowance ? item('Allowance', e(JSON.stringify(b.allowance))) : '') +
        refBtn(ref(b), 'Inspect Bet') +
        (o && this.timeline.attempts.some((a) => a.outcome && a.bet.openedAt < b.openedAt)
          ? action('compare-bets', 'Compare to earlier work', b.id, 'link', 'compare')
          : ''),
    )
    return (
      top +
      '<div class="columns"><div class="stack">' +
      details +
      comparison +
      '</div><div class="side-stack stack">' +
      links +
      this.guardCard(b, r) +
      this.deliveryCard(b) +
      '</div></div>'
    )
  },
  deliveryCard(b) {
    const items = all(this.s, 'return').filter((r) => r.bet === b.id)
    return items.length
      ? block(
          'Returns',
          items
            .map(
              (r) =>
                '<div class="check-row">' +
                badge(r.use) +
                ' ' +
                refBtn(ref(r)) +
                item('Destination', refBtn(r.destination)) +
                headStatus(this, ref(r)) +
                '</div>',
            )
            .join(''),
        )
      : ''
  },
  guardCard(b, r) {
    if (r.settlement || !r.outcome) return ''
    const disposition = {
      improvement: 'accept',
      reassessment: 'reverify',
      investigation: 'complete-investigation',
    }[b.purpose]
    const result = can(this.s, {
      op: 'settleBet',
      bet: b.id,
      id: uid('seal'),
      reason: 'Preview',
      disposition,
      approved: true,
    })
    return block(
      'Before approval',
      result.ok
        ? note('Recorded requirements are satisfied. Your decision is still needed.', 'good')
        : note(e(result.error) + ' ' + e(result.details.join(' · ')), 'warn'),
    )
  },
  controls() {
    const s = this.s,
      p = this.p,
      b = s.bindings[p],
      f = this.problem
    const controls = ['spec', 'dag']
      .map((role) => {
        const control = b[role] ? current(s, b[role]) : null
        const label = role === 'spec' ? 'Spec' : 'Plan DAG'
        if (!control)
          return block(
            label,
            emptyBox(
              role === 'spec'
                ? 'Inline criteria are enough for a direct attempt. A design anchor can receive child work.'
                : 'Optional work order. Steps can stand for commits, PRs or documents.',
              this.cta('control', 'Create ' + label, role, 'outline-btn', 'plus'),
            ),
          )
        const rows = control.anchors
          .map((r) => {
            const a = get(s, r)
            return (
              '<div class="anchor">' +
              badge(a.unit ?? a.kind) +
              ' ' +
              refBtn(r) +
              '<p>' +
              e(a.text) +
              '</p>' +
              (a.after?.length
                ? item(
                    'After',
                    tags(a.after, (k) => refBtn(s.current[k])),
                  )
                : '') +
              (a.needs.length
                ? item(
                    'Requires',
                    tags(a.needs, (n) => refBtn(n.ref)),
                  )
                : '') +
              this.cta('anchor', 'Edit anchor', a.id, 'quiet', 'edit') +
              '</div>'
            )
          })
          .join('')
        return block(
          label,
          '<p class="wrap">' +
            e(textOf(control.content)) +
            '</p>' +
            refBtn(ref(control)) +
            (control.needs.length
              ? item(
                  'Requires',
                  tags(control.needs, (n) => refBtn(n.ref)),
                )
              : '') +
            rows +
            this.cta(
              'new-anchor',
              role === 'dag' ? 'Add step' : 'Add design anchor',
              role,
              'outline-btn',
              'plus',
            ),
          this.cta('control', 'Edit', role, 'quiet', 'edit'),
        )
      })
      .join('')
    const fCard = block(
      'Formulation',
      refBtn(ref(f)) +
        '<p>' +
        e(f.objective) +
        '</p>' +
        f.criteria
          .map(
            (k) =>
              '<div class="anchor">' +
              refBtn(s.current[k]) +
              '<p>' +
              e(current(s, k).text) +
              '</p>' +
              this.cta('anchor', 'Revise criterion', k, 'quiet', 'edit') +
              '</div>',
          )
          .join(''),
      this.cta('formulation', 'Edit intent', '', 'outline-btn', 'edit'),
    )
    const records = Object.values(s.records)
      .flat()
      .filter((r) => r.owner === p || r.problem === p || r.id === p)
    return (
      '<div class="columns"><div class="stack">' +
      fCard +
      controls +
      '</div><div class="stack side-stack">' +
      this.membership() +
      block(
        'Output history',
        s.records[b.output]
          ?.map(
            (r) =>
              '<div class="data-row">' +
              refBtn(ref(r)) +
              (r.producer ? linkBet(r.producer.id) : badge('Imported')) +
              '</div>',
          )
          .join('') || emptyBox('No candidates yet.'),
      ) +
      block(
        'All versions',
        tags(records, (r) => refBtn(ref(r))),
      ) +
      block(
        'Manual controls',
        note(
          'A control revision records an edit. To investigate the design itself, add a local child with its own Bet.',
        ) + this.cta('json', 'Advanced command', '', 'outline-btn', 'code'),
      ) +
      '</div></div>'
    )
  },
  intent() {
    const s = this.s,
      p = this.p,
      rows = feedback(s)
    const focus = rows.filter((x) => x.problem === p)
    const render = (x) => {
      const f = x.feedback,
        basis = ref(f)
      const impact = this.valid.impact(f.challenge ?? x.decisions.find((d) => d.source)?.source ?? f.subject)
      return (
        '<article class="feedback-item"><div class="section-head"><div class="actions">' +
        badge(x.open ? (f.challenge ? 'Challenged' : 'Open') : 'Closed', x.open ? 'warn' : 'good') +
        refBtn(basis) +
        '</div>' +
        action('node', title(s, x.problem), x.problem, 'link') +
        '</div><h3>' +
        e(f.text) +
        '</h3>' +
        item('Reviewed', refBtn(f.subject)) +
        (f.challenge ? item('Disputed', refBtn(f.challenge)) : '') +
        x.decisions
          .map(
            (d) =>
              '<div class="decision"><p>' +
              badge(d.disposition ?? 'Decision') +
              ' ' +
              e(d.reason) +
              '</p><div class="actions">' +
              (d.source ? 'Source ' + refBtn(d.source) : '') +
              (d.resolution ? 'Resolved by ' + refBtn(d.resolution) : '') +
              refBtn(ref(d)) +
              '</div></div>',
          )
          .join('') +
        (x.corrections.length
          ? item(
              'Bets',
              tags(x.corrections, (b) => linkBet(b.id)),
            )
          : '') +
        (x.related.length
          ? item(
              'Linked edits',
              tags(x.related, (k) => action('snapshot', 'v' + k, k, 'ref')),
            )
          : '') +
        (impact.affected.length
          ? item(
              'Consumers',
              tags(impact.affected, (r) => action('node', title(s, r.problem), r.problem, 'link')),
            )
          : '') +
        '<div class="actions">' +
        (x.open
          ? this.cta('decision', 'Diagnose or resolve', f.id, 'outline-btn', 'edit') +
            this.cta('correct', 'Corrective Bet', f.id, 'outline-btn', 'plus')
          : '') +
        action('inspect', 'Trace source', key(f.challenge ?? f.subject), 'quiet', 'link') +
        '</div></article>'
      )
    }
    const elsewhere = rows.filter((x) => x.problem !== p)
    return (
      '<div class="columns"><div class="stack">' +
      block(
        'At this Problem',
        focus.reverse().map(render).join('') ||
          emptyBox(
            'Leave a suggestion or challenge a specific claim.',
            this.cta('add-intent', 'Add intent', '', 'primary', 'plus'),
          ),
        this.cta('add-intent', 'Add intent', '', 'quiet', 'plus'),
      ) +
      (elsewhere.length ? block('Elsewhere in this project', elsewhere.reverse().map(render).join('')) : '') +
      '</div><div class="stack side-stack">' +
      this.reliance() +
      block(
        'How feedback works',
        note(
          'A suggestion keeps existing work available. A challenge suspends reliance on the disputed version and its consumers until the issue is resolved or dismissed.',
        ),
      ) +
      '</div></div>'
    )
  },
  reliance() {
    const s = this.s
    return block(
      'Current reliance',
      Object.entries(s.heads)
        .filter(([_, r]) => r)
        .map(([p, r]) => {
          const v = this.valid.evaluate(r)
          return (
            '<div class="check-row"><div class="section-head">' +
            action('node', title(s, p), p, 'link') +
            stateBadge(v) +
            '</div>' +
            (!v.ok ? headStatus(this, r) : refBtn(r)) +
            '</div>'
          )
        })
        .join('') || emptyBox('No committed versions yet.'),
    )
  },
  inspect(r) {
    const s = this.s,
      x = get(s, r),
      p = owner(s, r),
      impact = this.valid.impact(r)
    const changes = history(s, r.id)
    const creator = s.receipts.find((receipt) => receipt.created.some((rr) => same(rr, r)))
    const previous = s.records[r.id].map((rev) => refBtn(ref(rev))).join(' ')
    const rows = impact.affected
      .map(
        (item) =>
          '<div class="check-row">' +
          action('node', title(s, item.problem), item.problem, 'link') +
          ' ' +
          stateBadge(item.status) +
          tags(item.path, (r) => refBtn(r)) +
          '</div>',
      )
      .join('')
    const referenced = s.receipts.filter((row) => row.basis.some((a) => same(r, a)))
    const reason =
      x.kind === 'feedback'
        ? x.text
        : (x.reason ?? x.objective ?? x.text ?? x.hypothesis ?? x.observation ?? x.description)
    const ownFeedback = feedback(s, r)
    const tools =
      '<div class="actions">' +
      action('node', title(s, p), p, 'outline-btn', 'tree') +
      (x.producer || x.bet || x.type === 'bet' ? linkBet(x.producer?.id ?? x.bet ?? x.id) : '') +
      (!this.past ? action('feedback-ref', 'Review this version', key(r), 'primary', 'note') : '') +
      '</div>'
    const itemData = x.type === 'artifact' && x.content?.text ? previewContent(x.content) : ''
    this.modal(
      key(r),
      '<div class="actions">' +
        badge(x.type + ' · ' + (x.role ?? x.kind ?? 'record')) +
        action('snapshot', 'Created at v' + creator.version, creator.version, 'link', 'time') +
        '</div>' +
        tools +
        (reason ? '<p class="wrap">' + e(reason) + '</p>' : '') +
        itemData +
        (p && x.type === 'artifact' ? headStatus(this, r) : '') +
        (x.needs?.length
          ? item(
              'Depends on',
              tags(x.needs, (n) => refBtn(n.ref)),
            )
          : '') +
        (creator.basis.length
          ? item(
              'Based on',
              tags(creator.basis, (n) => refBtn(n)),
            )
          : '') +
        (referenced.length
          ? item(
              'Inspired',
              tags(referenced, (r) => action('snapshot', 'v' + r.version, r.version, 'ref')),
            )
          : '') +
        (s.records[r.id].length > 1 ? item('Versions', previous) : '') +
        (ownFeedback.length
          ? group(
              'Feedback on this version',
              ownFeedback
                .map((y) => '<p>' + refBtn(ref(y.feedback)) + ' ' + e(y.feedback.text) + '</p>')
                .join(''),
              true,
            )
          : '') +
        '<h4>Dependency paths to current outputs</h4>' +
        (rows || '<small>No current output relies on this reference.</small>') +
        (impact.unaffected.length
          ? group(
              'Unaffected outputs',
              tags(impact.unaffected, (o) => refBtn(o.head)),
            )
          : '') +
        group('Exact record', pre(x)) +
        group(
          'Journal changes',
          changes
            .map(
              (c) =>
                '<p>' +
                action('snapshot', 'v' + c.version, c.version, 'ref') +
                ' ' +
                e(c.reason ?? c.operation) +
                '</p>',
            )
            .join(''),
        ),
    )
  },
  alternatives() {
    const s = this.s,
      h = this.h
    const choices = Object.values(s.current)
      .map((r) => get(s, r))
      .filter((x) => x.type === 'idea' && x.problem === this.p)
    this.modal(
      'Alternative Ideas',
      choices
        .map(
          (i) =>
            '<div class="pick-block"><div class="section-head">' +
            refBtn(ref(i)) +
            (same(h, i)
              ? badge('Selected', 'good')
              : this.cta('select-idea', 'Select', i.id, 'outline-btn')) +
            '</div><p>' +
            e(i.hypothesis) +
            '</p>' +
            item('Parts', tags(i.parts, (k) => action('node', title(s, k), k, 'link')) || 'None') +
            item(
              'Evidence',
              tags(i.investigations, (k) => action('node', title(s, k), k, 'link')),
            ) +
            this.cta('revise-idea', 'Revise', i.id, 'quiet', 'edit') +
            '</div>',
        )
        .join('') +
        '<div class="actions">' +
        this.cta('idea', 'New Idea', '', 'outline-btn', 'plus') +
        action('compare', 'Compare revisions', '', 'quiet', 'compare') +
        '</div>',
    )
  },
  compare() {
    const s = this.s,
      ideas = all(s, 'idea').filter((i) => i.problem === this.p)
    const pairs = ideas.map((i) => [key(i), key(i) + ' · ' + short(i.hypothesis, 42)])
    const prev = this.timeline.selections.at(-2)
    this.modal(
      'Compare reductions',
      '<div class="pair">' +
        select('first', 'Earlier Idea', pairs, prev ? key(prev.after) : pairs[0][0]) +
        select('second', 'Later Idea', pairs, key(this.h)) +
        '</div><div id="comparison"></div>' +
        note(
          'Membership changes describe structure. Applicability follows separately from proof and declared inputs.',
        ),
    )
    const update = () => {
      const a = parse($('[name=first]').value),
        b = parse($('[name=second]').value)
      const d = compareIdeas(s, a, b)
      $('#comparison').innerHTML =
        Object.entries(d)
          .map(([k, children]) =>
            item(
              { added: 'Added', retained: 'Retained', removed: 'Removed', changedRole: 'Changed role' }[k],
              children.length
                ? tags(children, (x) => {
                    const p = x.child ?? x
                    return action(
                      'node',
                      title(s, p) + (x.child ? ' · ' + x.from + ' → ' + x.to : ''),
                      p,
                      'link',
                    )
                  })
                : 'None',
            ),
          )
          .join('') + group('Exact reductions', pre(get(s, a)) + pre(get(s, b)))
    }
    for (const el of $$('#panel select')) el.onchange = update
    update()
  },
  guide() {
    this.modal(
      'How it works',
      '<p>Start with one Problem. An Idea explains how to meet it. A Bet predicts one observable improvement and pins that context.</p>' +
        block(
          '1 · Shape the work',
          '<p>Choose an alternative Idea (OR), require parts (AND), or investigate a question (EVIDENCE). Each child has its own full workspace.</p>',
        ) +
        block(
          '2 · Test an attempt',
          '<p>Design a Bet. Write the candidate yourself or assign coding agents. Record evidence and judge each check. Only your explicit acceptance advances the output.</p>',
        ) +
        block(
          '3 · Add intent anywhere',
          '<p>Select a node and use Add intent. A suggestion invites work. A challenge suspends a precise claim. Revise the responsible criterion, then repair or reverify affected work.</p>',
        ) +
        block(
          '4 · See what compounded',
          '<p>Temporal shows earlier trials and separate advances. Results lists actual child contributions. Use the version button for a read-only history or fork a copy at any point.</p>',
        ) +
        '<div class="actions">' +
        action('versions', 'Try a walkthrough', '', 'outline-btn', 'time') +
        action('new', 'New project', '', 'primary', 'plus') +
        '</div>',
    )
  },
  handlePanel(act, v) {
    switch (act) {
      case 'inspect':
        this.inspect(parse(v))
        return true
      case 'alternatives':
        this.alternatives()
        return true
      case 'compare':
        this.compare()
        return true
      case 'opened': {
        const b = once(this.s, v, 'bet')
        this.tab = 'space'
        this.snapshot(b.openedAt, b.problem.id)
        return true
      }
    }
    return false
  },
}
