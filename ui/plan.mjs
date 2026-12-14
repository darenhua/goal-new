import { design } from '../agents/plan.mjs'
import { ensure } from '../lib/records.mjs'
import { mutateSeries } from './storage.mjs'
import { $, $$, e, uid, check, field, area, select, group, note, pre, lines } from './common.mjs'

export const planning = {
  adoptPlan(job) {
    const { plan } = job
    const state = this.s
    const prefix = uid('plan')
    const prior = this.timeline.attempts
    const ongoing = prior.filter((a) => !a.settlement)
    const prompt =
      note(
        'Review the selected Idea and proposed work. Existing children and controls stay in place. New children are retained locally. Plan steps run in the order shown. No model calls are made here.',
      ) +
      area('hypothesis', 'Proposed Idea', plan.hypothesis, 3) +
      area('procedure', 'How to check the result', plan.procedure, 3) +
      (plan.parts.length ? '<h4>Child Problems</h4>' : '') +
      plan.parts
        .map(
          (part, i) =>
            '<fieldset><legend>' +
            check('include', part.title, i, true) +
            '</legend><div class="stack" id="part-' +
            i +
            '">' +
            '<div class="pair">' +
            field('title' + i, 'Title', part.title) +
            select(
              'use' + i,
              'Role',
              [
                ['part', 'AND · required'],
                ['evidence', 'Evidence · investigate'],
              ],
              part.use,
            ) +
            '</div>' +
            area('objective' + i, 'What should improve?', part.objective, 2) +
            area('criterion' + i, 'What must hold?', part.criterion, 2) +
            area('idea' + i, 'First Idea', part.hypothesis, 2) +
            area(
              'method' + i,
              'How to test',
              part.method ?? 'Inspect the result against this criterion. ' + part.criterion,
              2,
            ) +
            '</div></fieldset>',
        )
        .join('') +
      area(
        'steps',
        'Append plan steps',
        plan.steps.join('\n'),
        4,
        'One per line. Steps follow the existing DAG’s final steps in sequence. Adjust dependencies in Spec & plan.',
        false,
      ) +
      check('open', 'Open linked Bets for this Problem and each new child.', 'yes', !ongoing.length) +
      (prior.length
        ? select('prior', 'If opening a Bet, what prompted it?', [
            ['', 'Independent trial'],
            ...prior.map((a) => [a.bet.id, 'Follow ' + a.bet.id + ' · ' + a.bet.hypothesis]),
          ])
        : '') +
      (ongoing.length
        ? note(
            '<b>Still open</b> · ' +
              ongoing.map((a) => e(a.bet.id)).join(', ') +
              '. Changing the selected Idea can prevent acceptance under earlier pins.',
            'warn',
          ) + check('parallel', 'I reviewed these open attempts and want to add another Bet alongside them.')
        : '') +
      area(
        'integration',
        'Integrated behavior',
        this.problem.objective,
        3,
        'A separate observation for the whole when required parts are selected.',
      ) +
      field('reason', 'Why choose this approach?', 'Use the reviewed plan to test the current intent.') +
      '<div id="plan-preview"></div>' +
      check('approve', 'I reviewed the selected work and want to save this plan.', 'yes', false, 'required')
    const values = (fd) => ({
      prefix,
      hypothesis: fd.get('hypothesis'),
      procedure: fd.get('procedure'),
      reason: fd.get('reason'),
      integration: fd.get('integration'),
      parts: fd.getAll('include').map((i) => ({
        title: fd.get('title' + i),
        use: fd.get('use' + i),
        objective: fd.get('objective' + i),
        criterion: fd.get('criterion' + i),
        hypothesis: fd.get('idea' + i),
        method: fd.get('method' + i),
      })),
      steps: lines(fd.get('steps')),
      open: fd.has('open'),
      confirmParallel: fd.has('parallel'),
      prior: fd.get('prior') || null,
    })
    this.modal(
      'Review work plan',
      prompt,
      async (fd) => {
        ensure(fd.has('approve'), 'Review and confirm the selected work first')
        const selection = design(state, job, values(fd))
        const persisted = await mutateSeries(this.doc, selection.commands)
        this.adopt(persisted, job.request.problem, selection.opened[0] ?? null)
        this.notify(
          'Plan saved · ' +
            selection.created.length +
            ' new children · ' +
            selection.opened.length +
            ' open Bets',
        )
      },
      'Save reviewed plan',
      'wide',
    )
    const update = (ev) => {
      if (ev?.target.name !== 'approve') $('#panel [name=approve]').checked = false
      for (const input of $$('#panel [name=include]')) {
        const node = $('#part-' + input.value)
        node.hidden = !input.checked
        for (const f of $$('input,textarea,select', node)) f.disabled = !input.checked
      }
      const preview = $('#plan-preview')
      try {
        const controls = values(new FormData($('#panel form')))
        const plan = design(state, job, controls)
        const blocked = this.timeline.attempts.filter(
          (a) =>
            (!a.settlement && plan.state.selection[this.p].id !== a.bet.idea.id) ||
            (!a.settlement && plan.state.selection[this.p].rev !== a.bet.idea.rev),
        )
        preview.innerHTML =
          note(
            '<b>' +
              plan.created.length +
              ' new children · ' +
              plan.opened.length +
              ' open Bets</b><p>' +
              plan.commands.length +
              ' operations will be saved together. No candidates will be approved.</p>',
            'good',
          ) +
          (blocked.length
            ? note(
                'Earlier attempts keep their old Idea. Review ' +
                  blocked.map((a) => e(a.bet.id)).join(', ') +
                  '.',
                'warn',
              )
            : '') +
          group('Inspect exact commands', pre(plan.commands))
      } catch (err) {
        preview.innerHTML = note(e(err.message), 'warn')
      }
    }
    $('#panel form').oninput = update
    update()
  },
}
