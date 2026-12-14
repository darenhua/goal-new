import { feasibleMenu } from '../lib/feasibility.mjs'
import { reviewContent } from '../lib/math.mjs'
import { $, $$, e, fmt, area, block, group, note, badge, lines } from './common.mjs'

const pct = (x) => fmt(x * 100) + '%'
const row = (label, value) =>
  '<div class="data-row"><span>' + e(label) + '</span><b>' + e(value) + '</b></div>'
const basic = [
  'Keep count, 2, 1, 1, 0',
  'Clear count, 2, 1, 0, 1',
  'Try a demo, 3, 2, 1, 1',
  'Infer from history, 4, 1, 4/5, 9/10',
]

export function feasibilityView(container, nav, slider) {
  container.innerHTML =
    nav +
    '<div class="columns"><div class="stack">' +
    '<div id="guarantee" class="stack" aria-live="polite"></div>' +
    block(
      'What does a review reveal?',
      '<p>Suppose every choice starts as an independent fair guess and repair work is unlimited. The same review cap buys different amounts of information.</p>' +
        slider('bits', 'Binary choices', 3, 1, 12) +
        '<div id="bits-result"></div>',
    ) +
    '</div><div class="stack">' +
    block(
      'Two possible goals',
      '<p>After a rename, one user wants to keep a counter. Another wants a fresh start. Which policy can you choose before learning who is asking?</p>' +
        slider('credits', 'Work cap', 2, 0, 12) +
        slider('feedback', 'Review cap', 1, 1, 8) +
        slider('reliability', 'Target %', 80, 1, 100) +
        '<small>Both limits apply on every path. These are hypothetical policies and inputs.</small>',
    ) +
    block(
      'Edit the assumptions',
      area('states', 'Possible goals', 'Keep, Clear', 2) +
        area(
          'policies',
          'Policy menu',
          basic.join('\n'),
          7,
          'Each row lists name, maximum work, maximum reviews, then a success probability for each goal. Use commas between values. Up to five policies and five goals.',
        ) +
        '<small>This exercise uses the finite feasibility test in Theorem 1. It gives the best guarantee among these policies under the stated rates. Changes last until you leave this view.</small>',
    ) +
    '</div></div>'
  function update() {
    const input = (k) => $('[name=' + k + ']', container).value
    for (const el of $$('input[type=range]', container)) $('#out-' + el.name).value = el.value
    const bits = reviewContent(+input('bits'), +input('feedback'))
    $('#bits-result').innerHTML = [
      ['Pass or fail', bits.passFail],
      ['First wrong choice', bits.first],
      ['Every error', bits.all],
    ]
      .map(
        ([k, value]) =>
          '<div class="bar-row"><span>' +
          k +
          '</span><div class="bar"><i style="width:' +
          100 * value +
          '%"></i></div><b>' +
          pct(value) +
          '</b></div>',
      )
      .join('')
    try {
      const cells = (row) => row.split(',').map((x) => x.trim())
      const states = cells(input('states'))
      const choices = lines(input('policies')).map((s) => {
        const [name, work, reviews, ...rates] = cells(s)
        if (!name || !work || !reviews || rates.length !== states.length)
          throw Error('Each policy needs a name, both caps and one rate per goal.')
        return { name, work: Number(work), reviews: Number(reviews), rates }
      })
      for (const labels of [states, choices.map((c) => c.name)])
        if (labels.some((x) => !x) || new Set(labels).size < labels.length)
          throw Error('Use distinct labels for each policy and goal.')
      const menu = {
        choices,
        work: +input('credits'),
        reviews: +input('feedback'),
        target: input('reliability') + '/100',
      }
      const { atBudget: x, frontier, demand } = feasibleMenu(menu)
      const msg = x
        ? '<div class="scoreline"><b>' +
          pct(x.success) +
          '</b>' +
          badge(x.feasible ? 'Target met' : 'Below target', x.feasible ? 'good' : 'warn') +
          '</div>'
        : note('No policy in this menu fits both caps.', 'warn')
      const plan = choices
        .map(({ name, rates }, i) => {
          const k = x?.indices.indexOf(i) ?? -1
          return (
            '<tr><td>' +
            e(name) +
            '</td>' +
            rates.map((p) => '<td>' + e(p) + '</td>').join('') +
            '<td><b>' +
            (k < 0 ? 'Over cap' : e(x.policyMix[k])) +
            '</b></td></tr>'
          )
        })
        .join('')
      $('#guarantee').innerHTML = block(
        'Worst-case success',
        msg +
          row(
            'Work to reach ' + input('reliability') + '%',
            demand === null ? 'Unattainable from this menu' : demand + ' units',
          ) +
          '<div class="table-wrap"><table><thead><tr><th>Policy</th>' +
          states.map((k) => '<th>' + e(k) + '</th>').join('') +
          '<th>Use with probability</th></tr></thead><tbody>' +
          plan +
          '</tbody></table></div>' +
          (x
            ? '<p>Choose a policy using the last column. The resulting success rates hold for each goal individually.</p>' +
              states.map((value, i) => row(value + ' · success', x.perEnvironment[i])).join('') +
              group(
                'Why this is optimal',
                '<p>Here is one possible mix of goals. No eligible policy can score above ' +
                  e(x.exact) +
                  ' against that mix, so a higher worst-case guarantee is impossible.</p>' +
                  states.map((s, i) => row('Chance of ' + s, x.environmentMix[i])).join('') +
                  x.indices.map((k, i) => row(choices[k].name + ' · success', x.perPolicy[i])).join(''),
              )
            : '') +
          group(
            'Work and reliability at this review cap',
            frontier.map((z) => row(z.work + ' units', pct(z.success))).join('') || 'No available policies.',
          ),
      )
    } catch (err) {
      $('#guarantee').innerHTML = note(e(err.message), 'warn')
    }
  }
  container.oninput = update
  update()
}
