import { architecture, simulate } from '../lib/scenario.mjs'
import { key, ensure } from '../lib/records.mjs'
import {
  $,
  $$,
  action,
  e,
  badge,
  block,
  check,
  field,
  fmt,
  group,
  note,
  save,
  select,
  title,
} from './common.mjs'
const pct = (x) => fmt(x * 100) + '%'
const number = (name, label, value, min = 0, max = 1000000) =>
  field(name, label, value, { type: 'number', attr: 'min="' + min + '" max="' + max + '" step="1"' })
export const scenarios = {
  scenario(source = null) {
    const s = this.s,
      p = this.p
    const actual = this.head && this.valid.evaluate(this.head).ok
    const mode = source || (actual ? 'actual' : 'plan')
    const arch = architecture(s, p, mode)
    const explanation =
      mode === 'actual'
        ? 'This graph follows the exact dependencies of the accepted output, including any declared sibling dependencies.'
        : 'This graph models the selected required parts. It assumes the parent will use each part and leaves out optional investigations and extra dependencies.'
    const model = select(
      'from',
      'Build model from',
      [
        ...(actual ? [['actual', 'Accepted output and dependencies']] : []),
        ['plan', 'Selected Idea and required parts'],
      ],
      mode,
    )
    const inputs = arch.criteria
      .map(
        (a, i) =>
          '<div class="scenario-input"><div>' +
          check('pin', title(s, a.problem) + ' · ' + key(a.pin), i, i < 3) +
          '<small>' +
          e(a.text) +
          '</small></div>' +
          number('group' + i, 'Group', Math.min(8, 1 + Math.floor(i / 2)), 1, 8) +
          number('p' + i, 'Accuracy %', 50, 50, 100) +
          '</div>',
      )
      .join('')
    const costs = arch.nodes.map((n, i) => number('cost' + i, n.title + ' · ' + key(n.pin), 1)).join('')
    const conditions =
      'Treat each checked criterion as one uncertain binary decision. Predictions are independent. Construction is exact. A review reports every error in the first failing group. Work starts from a fresh build. One unit per output is the starting assumption. These are hypothetical units and probabilities.'
    this.modal(
      'Repair costs · ' + title(s, p),
      model +
        '<small>' +
        e(explanation) +
        '</small>' +
        '<div class="triple">' +
        number('budget', 'Work units', arch.nodes.length + Math.min(3, arch.nodes.length)) +
        number('limit', 'Reviews', 2, 0, 100) +
        number('target', 'Target %', 80, 1, 100) +
        '</div>' +
        '<div id="scenario-result" aria-live="polite"></div>' +
        note(conditions) +
        '<h4>Model up to eight criteria</h4><small>Lower group numbers are reviewed first. Choices in the same failing group can be repaired together.</small>' +
        inputs +
        group('Work per output · ' + arch.nodes.length, costs) +
        '<div id="scenario-costs" class="stack"></div>' +
        '<small>Adjustments last until you switch models or close this view. Use Save calculation to keep the inputs, exact pins and computed rows as JSON. Running a calculation never dispatches work.</small>',
      null,
      '',
      'wide',
    )
    const panel = $('#panel')
    const update = () => {
      const result = $('#scenario-result'),
        details = $('#scenario-costs')
      const val = (name) => $('[name=' + name + ']', panel).valueAsNumber
      try {
        const selected = $$('[name=pin]', panel)
        for (const [i, box] of selected.entries()) {
          $('[name=group' + i + ']', panel).disabled = !box.checked
          $('[name=p' + i + ']', panel).disabled = !box.checked
        }
        ensure($('form', panel).matches(':valid'), 'Use whole numbers within the displayed ranges.')
        const costs = Object.fromEntries(arch.nodes.map((n, i) => [n.id, val('cost' + i)]))
        const choices = selected.flatMap((box, i) =>
          box.checked
            ? [{ key: key(arch.criteria[i].pin), group: val('group' + i), accuracy: val('p' + i) / 100 }]
            : [],
        )
        const x = simulate(arch, {
          choices,
          costs,
          work: val('budget'),
          reviews: val('limit'),
          target: val('target') / 100,
        })
        const r = x.recovery,
          order = x.input.protocol.map((a) => a.join('')).join(' | ')
        this.scenarioExport = { format: 'intent-scenario/1', project: this.doc.id, ...x }
        const changed = x.impacts
          .map(
            ({ label, criterion, cost, nodes, pivotal }) =>
              '<tr><td><b>' +
              label +
              '</b> · ' +
              e(key(criterion)) +
              '</td><td>' +
              e(nodes.map((id) => title(s, id)).join(', ')) +
              '</td><td>' +
              fmt(cost) +
              '</td><td>' +
              pct(pivotal) +
              '</td></tr>',
          )
          .join('')
        result.innerHTML = block(
          'Modeled recovery · ' + order,
          '<div class="scoreline"><b>' +
            pct(r.success) +
            '</b><span>' +
            r.feasible +
            ' of ' +
            r.rows.length +
            ' error sets fit</span></div>' +
            '<div class="data-row"><span>Work to reach ' +
            pct(x.target) +
            '</span><b>' +
            (x.required == null ? 'More reviews needed' : fmt(x.required) + ' units') +
            '</b></div>' +
            '<div class="data-row"><span>If one review reported all errors</span><b>' +
            pct(x.mergedSuccess) +
            '</b></div>' +
            '<small>Build · ' +
            fmt(r.build) +
            ' units. Shared outputs are charged once per group. The final confirmation uses one review.</small>',
          action('save-scenario', 'Save calculation', '', 'outline-btn', 'downfile'),
        )
        details.innerHTML =
          block(
            'What a change would cost',
            '<div class="table-wrap"><table><thead><tr><th>Choice</th><th>Rebuild</th><th>Work</th><th>Pivotal</th></tr></thead><tbody>' +
              changed +
              '</tbody></table></div>' +
              '<small>Pivotal is the probability that correcting just that prediction changes failure into success for these caps.</small>',
          ) +
          group(
            'Every error set',
            '<div class="table-wrap"><table><thead><tr><th>Errors</th><th>Work</th><th>Reviews</th><th>Mass</th><th>Fits</th></tr></thead><tbody>' +
              r.rows
                .map(
                  (row) =>
                    '<tr><td>' +
                    e(row.errors.join('') || '∅') +
                    '</td><td>' +
                    e([r.build, ...row.repairs.map((z) => z.cost)].join(' + ')) +
                    '</td><td>' +
                    row.reviews +
                    '</td><td>' +
                    pct(row.probability) +
                    '</td><td>' +
                    badge(row.ok ? 'Yes' : 'No', row.ok ? 'good' : 'warn') +
                    '</td></tr>',
                )
                .join('') +
              '</tbody></table></div>',
          )
      } catch (err) {
        this.scenarioExport = null
        result.innerHTML = note(e(err.message), 'warn')
        details.innerHTML = ''
      }
    }
    $('[name=from]', panel).onchange = (ev) => this.scenario(ev.target.value)
    $('form', panel).oninput = update
    update()
  },
  saveScenario() {
    ensure(this.scenarioExport, 'Adjust the calculation first')
    save('recovery-v' + this.s.version + '.json', this.scenarioExport)
  },
}
