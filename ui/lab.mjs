import { feasibilityView } from './feasibility.mjs'
import { profile, threshold, demand, allocate, guaranteed, counterGraph } from '../lib/math.mjs'
import { tally, pairedSummary } from '../lib/measure.mjs'
import { create, data, portable } from './storage.mjs'
import { $, $$, e, fmt, action, icon, badge, note, pre, block, group, select } from './common.mjs'

const veilGraph = {
  nodes: ['A', 'B', 'C', 'handler', 'endpoint'].map((id) => ({ id, cost: 1 })),
  edges: [
    ['A', 'handler'],
    ['B', 'handler'],
    ['C', 'handler'],
    ['handler', 'endpoint'],
  ],
  invalidates: { A: ['A'], B: ['B'], C: ['C'] },
}
const pct = (p) => fmt(p * 100) + '%'
function openViewer(batch, run = null) {
  const viewer = portable ? location.href.split('#')[0] : '/viewer'
  const link =
    viewer + '#/' + (run ? 'r/' + encodeURIComponent(run.id) : '') + '?set=' + encodeURIComponent(batch.batch)
  return (
    '<a data-episode="' +
    e(run?.id ?? '') +
    '" href="' +
    e(link) +
    '" class="btn link" target="_blank" rel="noreferrer noopener">' +
    (run ? 'Open full episode' : 'Open benchmark viewer') +
    icon('arrow') +
    '</a>'
  )
}
const armLabel = (arm, alt) =>
  arm === 'direct' ? 'Direct Claude Code' : alt ? 'One worker · alternatives' : 'Realizing Intent · team'
const cohorts = [
  ['pilot', 'Development pilot'],
  ['validation', 'Frozen team'],
  ['alternatives', 'One worker'],
]
const cohort = (scores, name) =>
  name === 'alternatives' && scores.alternatives
    ? scores.alternatives
    : name === 'validation' && scores.validation
      ? scores.validation
      : scores
function alternativesRow(a) {
  const v = a.alternatives
  if (!v) return ''
  return (
    '<div class="actions">' +
    Object.entries(v.flags)
      .map(([k, flip]) => badge(k + ' · ' + (flip ? 'other' : 'first'), flip ? 'blue' : ''))
      .join('') +
    '</div>' +
    (v.summary
      ? group('Worker’s interpretations', pre(v.summary))
      : '<p>Only ' +
        e(v.changed.join(', ') || 'no flags') +
        ' changed. The handler body stayed identical.</p>') +
    '<small class="wrap">Implementation · ' +
    e(v.bodyHash.slice(7, 23)) +
    '…</small>'
  )
}
function scoreCard(pairs, arm, alt) {
  const n = pairs.length,
    { wins, first, tokens, reviews, incomplete, fixes, regressions, withheld, seconds, lateTokens } = tally(
      pairs,
      arm,
    )
  return (
    '<section class="card score ' +
    arm +
    '"><h3>' +
    armLabel(arm, alt) +
    '</h3><div class="scoreline"><b>' +
    wins +
    ' / ' +
    n +
    '</b><span>confirmed</span></div>' +
    '<div class="result-dots">' +
    pairs
      .map((x) => {
        const run = x[arm]
        const label = e(
          x.resource +
            (run.withheld ? ' · submission withheld' : run.success ? ' · confirmed' : ' · unconfirmed'),
        )
        return (
          '<button aria-label="Inspect ' +
          label +
          '" title="' +
          label +
          '" data-act="pair" data-value="' +
          x.index +
          '" class="' +
          (run.withheld ? 'withheld' : run.success ? 'won' : 'lost') +
          '">' +
          (run.withheld ? '?' : icon(run.success ? 'check' : 'x', 14)) +
          '</button>'
        )
      })
      .join('') +
    '</div>' +
    (withheld
      ? note(
          'Incomplete accounting withheld a submission in ' +
            withheld +
            ' of ' +
            n +
            ' runs. These count as unconfirmed.',
          'warn',
        )
      : '') +
    '<div class="stats-line"><span><strong>' +
    first +
    '</strong> first try</span><span><strong>' +
    reviews +
    '</strong> reviews</span><span><strong>' +
    fmt(tokens) +
    '</strong> ' +
    (incomplete ? 'known tokens' : 'tokens') +
    '</span></div>' +
    '<small>' +
    fixes +
    ' choices gained credit · ' +
    regressions +
    ' lost credit · ' +
    fmt(seconds) +
    ' s total' +
    (lateTokens ? ' · ' + fmt(lateTokens) + ' extra tokens after cutoff' : '') +
    '</small></section>'
  )
}
function scoreCell(x) {
  return (
    badge(
      x.withheld
        ? 'Withheld · meter'
        : x.success
          ? x.attempts.length === 1
            ? 'First try'
            : 'Repaired'
          : x.status === 'reviews'
            ? 'Review cap'
            : x.status,
      x.success ? (x.attempts.length === 1 ? 'good' : 'blue') : 'warn',
    ) +
    '<small>' +
    fmt(x.tokens) +
    (x.incomplete ? ' known tokens' : ' tokens') +
    ' · ' +
    fmt(x.seconds) +
    ' s</small>'
  )
}
function slider(name, text, value, min, max, step = 1) {
  return (
    '<label class="range"><span>' +
    e(text) +
    '<output id="out-' +
    name +
    '">' +
    value +
    '</output></span><input type="range" name="' +
    name +
    '" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" value="' +
    value +
    '"></label>'
  )
}
export const lab = {
  lab() {
    return (
      '<div class="kicker">Evaluation lab</div><h1>What did we recover?</h1>' +
      '<p class="objective">Compare live submissions, then explore how the order of review changes what can be repaired.</p>' +
      '<div id="lab-content" class="stack">Loading records…</div>'
    )
  },
  async renderLab() {
    this.scores ??= await data('eval/scores')
    const container = $('#lab-content')
    if (!container) return
    const { calibration } = this.scores
    const batch = cohort(this.scores, this.cohort)
    const { pairs, caps, versions } = batch
    const alt = batch.policy === 'alternatives'
    const withheld = pairs.filter((r) => r.team.withheld || r.direct.withheld)
    const { both, neither, teamOnly, directOnly } =
      withheld.length === pairs.length
        ? { both: [], neither: [], teamOnly: [], directOnly: [] }
        : pairedSummary(pairs.filter((r) => !withheld.includes(r)))
    const mismatch =
      pairs.find((row) => !row.direct.success && !row.team.success) ??
      pairs.find((row) => row.team.attempts.length > 1)
    const sets = [
      ['Both', both],
      [alt ? 'Worker only' : 'Team only', teamOnly],
      ['Direct only', directOnly],
      ['Neither', neither],
    ]
    if (withheld.length) sets.push(['Withheld', withheld.map((r) => r.resource)])
    const headline = sets.map(([l, n]) => l + ' ' + n.length).join(' · ')
    const usage =
      'Token totals include cache traffic. The two arms use different provider reporting paths.' +
      (alt ? ' Applying flags used no model tokens.' : '')
    const audits = pairs.map((x) => x.team.audit).filter(Boolean)
    const count = (k) => audits.reduce((n, m) => n + m[k], 0)
    const provenance = audits.length
      ? '<p>The archived controller and grader hashes matched. Reconstructed ' +
        count('contexts') +
        ' public contexts and ' +
        count('matched') +
        ' of ' +
        (count('matched') + count('unavailable')) +
        ' controller prompt hashes.' +
        (count('unavailable')
          ? ' Earlier model replies needed by the other worker prompts were not retained.'
          : '') +
        ' All eight direct initial instructions and their hashes matched. The internal Claude Code conversation is outside this replay.</p>'
      : ''
    const selector =
      '<div class="actions">' +
      cohorts
        .filter(([k]) => k === 'pilot' || this.scores[k])
        .map(([k, t]) => {
          const set = cohort(this.scores, k)
          const w = pairedSummary(set.pairs)
          return action(
            'cohort',
            t +
              ' · ' +
              w.team.wins +
              ' vs ' +
              w.direct.wins +
              (w.team.withheld ? ' · ' + w.team.withheld + ' withheld' : ''),
            k,
            batch === set ? 'primary' : 'outline-btn',
          )
        })
        .join('') +
      '</div>'
    const mechanism = alt
      ? 'One worker inferred two interpretations for each public label. To correct a rejection the controller flipped only disclosed flags, with no additional model calls. The implementation body was verified byte for byte.'
      : 'A coordinator, worker and fresh reviewer handled the first team submission. A worker handled disclosed errors.'
    const sections = [
      ['live', 'Live comparisons'],
      ['local', 'Local runs'],
      ['theory', 'Recovery region'],
      ['policies', 'Policy choice'],
      ['changing', 'Changing intent'],
    ]
    const active = this.labTab ?? 'live'
    const nav =
      '<nav class="tabs">' +
      sections
        .map(
          ([k, t]) =>
            '<button data-act="lab-tab" data-value="' +
            k +
            '" class="' +
            (k === active ? 'selected' : '') +
            '">' +
            t +
            '</button>',
        )
        .join('') +
      '</nav>'
    if (active === 'local') return this.evaluations(container, nav)
    if (active === 'policies') return feasibilityView(container, nav, slider)
    if (active === 'live') {
      const table =
        '<div class="table-wrap"><table><thead><tr><th>Service</th><th>Protocol</th><th>' +
        armLabel('team', alt) +
        '</th><th>Direct</th><th>Trace</th></tr></thead><tbody>' +
        pairs
          .map(
            (row) =>
              '<tr><td><b>' +
              e(row.resource) +
              '</b></td><td><code>' +
              e(row.protocol) +
              '</code></td><td>' +
              scoreCell(row.team) +
              '</td><td>' +
              scoreCell(row.direct) +
              '</td><td>' +
              action('pair', 'Inspect', row.index, 'outline-btn', 'side') +
              '</td></tr>',
          )
          .join('') +
        '</tbody></table></div>'
      container.innerHTML =
        nav +
        selector +
        '<div class="pair scores">' +
        scoreCard(pairs, 'team', alt) +
        scoreCard(pairs, 'direct', alt) +
        '</div>' +
        note(
          '<b>' +
            e(headline) +
            '.</b> ' +
            e(usage) +
            ' ' +
            (versions
              ? 'A small follow-up on distinct services from the same task family.'
              : 'A small development pilot with familiar tasks. The controller evolved during this run.'),
          'blue',
        ) +
        block(
          'Matched HTTP services',
          table +
            group(
              'How to interpret these runs',
              '<p>Both arms used Claude Code Haiku and the same choice labels without hints. Each episode had three decisions, ' +
                caps.reviews +
                ' HTTP reviews, ' +
                fmt(caps.credits * batch.tokenRate) +
                ' metered tokens and ' +
                caps.seconds +
                ' seconds. ' +
                mechanism +
                ' Direct Claude Code used the veil bridge.</p><p>Each run was stored and regraded against isolated HTTP probes. Changes in credit reflect the original grader. A global check can remove credit for operations that still work. The debugging pair is excluded. The few paired results cannot establish which strategy works better in general.</p>' +
                provenance +
                sets
                  .filter(([, items]) => items.length)
                  .map(([l, items]) => '<p><b>' + e(l) + '</b> · ' + e(items.join(', ')) + '</p>')
                  .join('') +
                pre({
                  batch: batch.batch,
                  seed: batch.seed,
                  created: batch.created,
                  versions: versions ?? 'Controller version unrecorded',
                  allEpisodesRegraded: this.scores.verified,
                }),
            ),
          openViewer(batch),
        ) +
        (mismatch
          ? block(
              'Inspect a mismatch',
              '<p>Follow the reviewer’s disclosures for ' +
                e(mismatch.resource) +
                ' and compare the submitted changes. Try a new branch from the first rejection without changing the score.</p>' +
                action('pair', 'Compare submissions', mismatch.index, 'outline-btn', 'arrow'),
            )
          : '')
      container.innerHTML += block(
        'Beyond the review cap',
        '<p>Open a separate Tickets practice branch. Follow two unsuccessful code changes, then see how explicit examples at two child Problems changed the HTTP result.</p>' +
          action('sample', 'Inspect live practice', 'practice-live', 'outline-btn', 'arrow'),
      )
    } else if (active === 'theory') {
      container.innerHTML =
        nav +
        '<div class="columns"><div class="stack" id="model-result"></div><div class="side-stack stack">' +
        block(
          'Set the conditions',
          '<div id="controls" class="stack">' +
            select('graph', 'Rebuild graph', [
              ['paper', 'Paper · shared lookup'],
              ['veil', 'veil · shared handler'],
            ]) +
            select('protocol', 'Review groups', ['A|B|C', 'AB|C', 'ABC'], 'AB|C') +
            slider('work', 'Rebuild units', 9, 4, 16) +
            slider('reviews', 'Review cap', 2, 1, 4) +
            ['A', 'B', 'C'].map((k) => slider(k, k + ' prediction accuracy', 50, 50, 100, 5)).join('') +
            '</div>',
        ) +
        note(
          'This calculation assumes fixed binary choices, independent predictions, exact implementation and no clues beyond ordered review. It does not predict live model scores.',
        ) +
        '</div></div>'
      const update = () => {
        const val = (k) => $('#controls [name=' + k + ']').value
        const graph = val('graph') === 'paper' ? counterGraph : veilGraph
        const p = Object.fromEntries(['A', 'B', 'C'].map((k) => [k, +val(k) / 100]))
        const x = { graph, p, work: +val('work'), reviews: +val('reviews'), protocol: val('protocol') }
        for (const el of $$('#controls input'))
          $('#out-' + el.name).value = el.value + (el.name.length === 1 ? '%' : '')
        const forecast = profile(x),
          q = demand(x, 0.8)
        const byProtocol = ['A|B|C', 'AB|C', 'ABC']
          .map((protocol) => {
            const r = profile({ ...x, protocol })
            return (
              '<div class="bar-row"><code>' +
              protocol +
              '</code><div class="bar"><i style="width:' +
              100 * r.success +
              '%"></i></div><b>' +
              pct(r.success) +
              '</b></div>'
            )
          })
          .join('')
        const matrix =
          '<div class="table-wrap"><table><thead><tr><th>Errors</th><th>Work</th><th>Reviews</th><th>Mass</th><th>Fits</th></tr></thead><tbody>' +
          forecast.rows
            .map(
              (r) =>
                '<tr><td>' +
                e(r.errors.join('') || '∅') +
                '</td><td>' +
                e([forecast.build, ...r.repairs.map((a) => a.cost)].join(' + ')) +
                ' = ' +
                r.cost +
                '</td><td>' +
                r.reviews +
                '</td><td>' +
                pct(r.probability) +
                '</td><td>' +
                badge(r.ok ? 'Yes' : 'No', r.ok ? 'good' : 'warn') +
                '</td></tr>',
            )
            .join('') +
          '</tbody></table></div>'
        const measured = ['A|B|C', 'AB|C', 'ABC']
          .map(
            (protocol) =>
              '<div class="data-row"><code>' +
              protocol +
              '</code><b>' +
              calibration.filter((r) => r.protocol === protocol && r.success).length +
              ' of ' +
              calibration.filter((r) => r.protocol === protocol).length +
              '</b></div>',
          )
          .join('')
        $('#model-result').innerHTML =
          block(
            'Exact recovery probability',
            '<div class="scoreline"><b>' +
              pct(forecast.success) +
              '</b><span>' +
              forecast.feasible +
              ' of 8 error sets fit</span></div>' +
              byProtocol +
              '<p>Work needed for 80% reliability with this review cap · <strong>' +
              (Number.isFinite(q) ? q + ' units' : 'Unattainable') +
              '</strong></p>',
          ) +
          block(
            'Which mistakes fit?',
            matrix +
              '<small>The build costs five. Each nonempty failing group adds one review and the union of its rebuild nodes. Shared nodes are charged once per group.</small>',
          ) +
          block(
            'Where would better prediction help?',
            Object.entries(forecast.sensitivity)
              .map(
                ([k, z]) =>
                  '<div class="data-row"><code>' +
                  k +
                  '</code><span>' +
                  pct(z) +
                  ' pivotal · ' +
                  priceText(graph, k) +
                  '</span></div>',
              )
              .join('') +
              '<small>Multiply pivotal probability by the accuracy gain when the repair budget stays fixed.</small>',
          ) +
          this.inferenceCard(x) +
          (graph === veilGraph && x.work === 9 && x.reviews === 2 && Object.values(p).every((v) => v === 0.5)
            ? block(
                'Synthetic HTTP calibration · no LLM',
                measured +
                  '<small>One isolated run per initial error set, on the shared handler graph. Rebuild units measure affected work. Live episodes meter model tokens separately.</small>',
              )
            : block(
                'Synthetic HTTP calibration',
                note(
                  'Use the veil graph with nine rebuild units, two reviews and fair guesses to compare the predictions to all ' +
                    calibration.length +
                    ' synthetic runs. ' +
                    action('model-calibration', 'Use these settings', '', 'link'),
                ),
              ))
      }
      $('#controls').oninput = update
      update()
    } else {
      container.innerHTML =
        nav +
        '<div class="columns"><div class="stack">' +
        block(
          'How many levels can we distinguish?',
          '<p>For one fixed unknown threshold, each batch can use the answers from earlier batches. Spread demonstrations as evenly as possible.</p>' +
            slider('probes', 'Demonstrations', 9, 0, 63) +
            slider('batches', 'Batches', 3, 1, 8) +
            '<div id="depth"></div>',
        ) +
        block(
          'When the demo adds work',
          '<p>A user can change the question after seeing a version. Compare the worst continuation across possible replies, including the cost of each demo.</p>' +
            slider('expense', 'Working prototype cost', 3, 1, 9) +
            '<div id="choice"></div>',
        ) +
        '</div>' +
        block(
          'See it in a project',
          '<p>The drink counter first needed stable IDs across edits. Later the user needed IDs to survive an import. That new obligation created a migration Problem. One earlier result was shared across both versions.</p>' +
            action('sample', 'Open the evolving counter', 'nested', 'primary', 'arrow'),
        ) +
        '</div>'
      const update = () => {
        const input = (k) => +$('[name=' + k + ']').value
        for (const k of ['probes', 'batches', 'expense']) $('#out-' + k).value = input(k)
        const result = threshold(64, input('probes'), input('batches'))
        $('#depth').innerHTML =
          '<div class="scoreline"><b>' +
          result.distinguishable +
          ' / 64</b><span>' +
          pct(result.success) +
          ' worst-case success</span></div>'
        const strategy = guaranteed(
          {
            root: {
              finish: Infinity,
              demos: [
                { name: 'Mock-up', cost: 1, replies: ['a', 'b'] },
                { name: 'Working prototype', cost: input('expense'), replies: ['c', 'd'] },
              ],
            },
            a: { finish: 2 },
            b: { finish: 7 },
            c: { finish: 1 },
            d: { finish: 4 },
          },
          'root',
          1,
        )
        $('#choice').innerHTML =
          '<p>Mock-up · 1 + max(2, 7) = 8</p><p>Prototype · ' +
          input('expense') +
          ' + max(1, 4) = ' +
          (input('expense') + 4) +
          '</p>' +
          note(e(strategy.action) + ' guarantees completion for ' + strategy.cost + ' credits.', 'good')
      }
      container.oninput = update
      update()
    }
  },
  inferenceCard(x) {
    const plans = [
      { label: 'Use the proposal', cost: 0, p: x.p },
      ...[...'ABC']
        .filter((k) => x.p[k] < 1)
        .map((k) => ({
          label: 'Improve ' + k + ' to ' + pct(Math.min(1, x.p[k] + 0.25)),
          cost: 1,
          p: { ...x.p, [k]: Math.min(1, x.p[k] + 0.25) },
        })),
    ]
    const ordered = allocate(x, plans)
    return block(
      'Spend a unit on prediction?',
      ordered
        .map(
          (plan, i) =>
            '<div class="data-row"><span>' +
            e(plan.label) +
            '</span>' +
            badge(pct(plan.success), i === 0 ? 'good' : '') +
            '</div>',
        )
        .join('') +
        '<small>Hypothetical menu. Buy up to 25 percentage points of accuracy on one choice for one unit, leaving less for repair. The table includes the cost of the purchase.</small>',
    )
  },
  compareRuns(index) {
    const batch = cohort(this.scores, this.cohort)
    const alt = batch.policy === 'alternatives'
    const row = batch.pairs.find((r) => r.index === Number(index))
    this.modal(
      'Compare · ' + row.resource,
      '<div class="actions">' +
        row.choices.map((c) => badge(c.id + ' · ' + c.label)).join('') +
        '</div>' +
        '<div class="pair">' +
        ['team', 'direct']
          .map((arm) => {
            const run = row[arm]
            return (
              '<div class="run-col"><h3>' +
              armLabel(arm, alt) +
              '</h3>' +
              scoreCell(run) +
              '<small>' +
              e(run.model) +
              ' · ' +
              e(row.protocol) +
              '</small>' +
              '<div>' +
              openViewer(batch, run) +
              '</div>' +
              run.attempts
                .map(
                  (a, i) =>
                    '<article class="check-row"><h4>Submission ' +
                    (i + 1) +
                    '</h4><p>Agent saw <b>' +
                    e(a.reply.confirmed ? 'Confirmed' : a.reply.errors.join(', ') || 'Rejection') +
                    '</b></p><p>Grader knew <b>' +
                    e(a.wrong.join(', ') || 'All correct') +
                    '</b></p>' +
                    a.usage
                      .map(
                        (t) =>
                          '<div class="data-row"><span>' +
                          e(t.role) +
                          '</span><span>' +
                          fmt(t.tokens) +
                          '</span></div>',
                      )
                      .join('') +
                    alternativesRow(a) +
                    (a.fixed.length || a.regressed.length
                      ? '<p>Gained credit ' +
                        e(a.fixed.join(', ') || 'none') +
                        ' · Lost credit ' +
                        e(a.regressed.join(', ') || 'none') +
                        '</p>'
                      : '') +
                    (a.failure
                      ? note(e(a.failure) + '. The grade cannot isolate which operations changed.', 'warn')
                      : '') +
                    (a.recommendations.length
                      ? '<small>Internal recommendations · ' + e(a.recommendations.join(' → ')) + '</small>'
                      : '') +
                    '<small class="wrap">SHA-256 · ' +
                    e(a.sourceHash.slice(0, 16)) +
                    '…</small></article>',
                )
                .join('') +
              (run.incomplete || !run.attempts.length
                ? note(
                    '<b>' +
                      (run.attempts.length ? 'Incomplete run' : 'No HTTP submission') +
                      '</b><p>' +
                      e(run.unsubmitted?.reason ?? 'Client stopped before review.') +
                      '</p>',
                    'warn',
                  )
                : '') +
              (run.unsubmitted?.calls.length
                ? group(
                    'Work outside graded submissions',
                    run.unsubmitted.calls
                      .map(
                        (t) =>
                          '<div class="data-row"><span>' +
                          e(t.role) +
                          (t.failed ? ' · stopped' : '') +
                          '</span><span>' +
                          (t.tokens == null ? 'Unknown usage' : fmt(t.tokens) + ' tokens') +
                          '</span></div>',
                      )
                      .join('') +
                      run.unsubmitted.drafts
                        .map(
                          (d) =>
                            '<p class="wrap">Worker draft · turn ' +
                            e(d.turn) +
                            '<br><small>' +
                            e(d.snapshot) +
                            '</small>' +
                            (d.postHocPass != null
                              ? '<br>Post-run check ' +
                                (d.postHocPass ? 'passed' : 'failed') +
                                ' · excluded from score.'
                              : '') +
                            '</p>',
                        )
                        .join(''),
                    true,
                  )
                : '') +
              group(
                'Usage details',
                pre({
                  tokens: run.meter,
                  seconds: run.seconds,
                  lateTokens: run.lateTokens,
                  unknown: run.incomplete,
                  aboveCap: run.overCap,
                  unattributedTokens: run.unattributedTokens,
                  replay: run.audit,
                }),
              ) +
              action('trial', 'Open as project', run.example, 'primary', 'arrow') +
              (arm === 'team' && run.attempts[0] && !run.attempts[0].reply.confirmed
                ? action('practice', 'Try the first correction', run.example, 'outline-btn', 'layers')
                : '') +
              '</div>'
            )
          })
          .join('') +
        '</div>' +
        note(
          'Opens a post-run reconstruction with submitted code and permitted feedback. ' +
            (alt
              ? 'The first worker drafted the implementation. A local switch change produced the follow-up. '
              : 'Correction nodes illustrate how a disclosed mismatch can guide a new Bet. ') +
            'Direct traces show the submissions and replies. The full grade stays in this comparison.',
        ),
      null,
      '',
      'wide',
    )
  },
  async handleLab(act, v) {
    if (act.startsWith('evaluation-')) return this.handleEvaluation(act, v)
    switch (act) {
      case 'cohort':
        this.cohort = v
        this.show(false, true)
        break
      case 'model-calibration': {
        for (const [k, v] of Object.entries({ graph: 'veil', work: 9, reviews: 2, A: 50, B: 50, C: 50 }))
          $('#controls [name=' + k + ']').value = v
        $('#controls').dispatchEvent(new Event('input'))
        break
      }
      case 'practice': {
        const sample = await data('examples/' + v)
        const later = sample.commands.findIndex(({ command: c }) => c.id === 'submit-2')
        const commands = later === -1 ? sample.commands : sample.commands.slice(0, later)
        const batch = cohort(this.scores, this.cohort)
        const { index, resource } = batch.pairs.find((row) => row.team.example === v)
        const doc = await create({
          ...sample,
          commands,
          exercise: { index, resource, seed: batch.seed },
          name: sample.name + ' · practice',
          marks: sample.marks.filter((m) => m.version <= commands.length),
        })
        this.adopt(doc, 'app', 'submit-1', 'results')
        const ids = commands
          .map((r) => r.command)
          .filter((c) => c.kind === 'feedback')
          .map((c) => c.id)
        this.betForm({
          prior: 'submit-1',
          feedbackId: ids[0],
          seed: {
            feedback: ids,
            procedure:
              'Recheck the disclosed behavior and confirm the other endpoints still work. This practice branch is outside the scored run.',
          },
        })
        break
      }
      case 'lab-tab':
        this.labTab = v
        this.show(false, true)
        break
      case 'pair':
        this.compareRuns(v)
        break
      case 'trial': {
        const doc = await create(await data('examples/' + v))
        this.adopt(doc, 'app', null, 'results')
        break
      }
      default:
        return false
    }
    return true
  },
}
function priceText(graph, k) {
  const r = profile({ graph }).rows.find((r) => r.errors.length === 1 && r.errors[0] === k)
  return r.repairs[0].cost + ' to repair alone'
}
