import { fileFields, chooseFiles, startingPoint } from './files.mjs'
import { stepFields, readSteps } from './actual.mjs'
import { all, current, get, key, once, parse, ref, same, settled, outcome } from '../lib/records.mjs'
import { owner, dag, relation } from '../lib/views.mjs'
import { effective, openFeedback, validity, betContext } from '../lib/validity.mjs'
import { apply, can, replay } from '../lib/core.mjs'
import { create } from './storage.mjs'
import {
  $,
  $$,
  e,
  uid,
  title,
  short,
  check,
  field,
  area,
  select,
  group,
  note,
  previewContent,
  textOf,
  label,
  refField,
  lines,
} from './common.mjs'

const str = (fd, name) => String(fd.get(name) ?? '').trim()
const selected = (fd, name) => fd.getAll(name).map(String)
const reason = () => field('reason', 'Why make this change?')
const scrollList = (s) => '<div class="scroll-list">' + s + '</div>'
const baseControls = (title = '', objective = '', criterion = '', hypothesis = '') =>
  field('title', 'Problem title', title, { placeholder: 'Keep order counts stable', attr: 'autofocus' }) +
  area('objective', 'What should improve?', objective, 3) +
  area('criterion', 'What must hold?', criterion, 2, 'One observable criterion per line.') +
  area('hypothesis', 'First Idea', hypothesis, 2, 'A possible way to meet the goal.')
const baseValues = (fd) => ({
  title: str(fd, 'title'),
  objective: str(fd, 'objective'),
  criteria: lines(str(fd, 'criterion')).map((text) => ({ id: uid('criterion'), text })),
  idea: { id: uid('idea'), hypothesis: str(fd, 'hypothesis') },
})
function revised(s, p, kind, values, fd, expected) {
  return {
    op: 'revise',
    kind,
    problem: p,
    reason: str(fd, 'reason'),
    expected: expected === undefined ? s.current[p] : expected,
    basis: selected(fd, 'basis').map(parse),
    ...values,
  }
}
function basisFields(s, prior = []) {
  const records = all(s)
    .filter((r) => ['judgment', 'bet', 'outcome', 'return', 'evidence', 'settlement'].includes(r.type))
    .reverse()
  if (!records.length) return ''
  return group(
    'Causal basis · optional',
    scrollList(
      records
        .map((r) =>
          check('basis', key(r) + ' · ' + short(label(s, ref(r)), 65), key(r), prior.includes(key(r))),
        )
        .join(''),
    ) + '<small>Citations explain a decision. They do not create a dependency.</small>',
    prior.length > 0,
  )
}
function dependencyFields(s, exclude = [], prefill = []) {
  const v = validity(s)
  const choices = [...Object.values(s.heads), ...Object.values(s.current)].filter(
    (r) => r && !exclude.includes(r.id),
  )
  const moved = prefill.filter((n) => !choices.some((r) => same(n.ref, r)))
  const stale = moved
    .map((n) => {
      const fresh = choices.find((r) => r.id === n.ref.id)
      const update = fresh && v.evaluate(fresh).ok ? [[key(fresh), 'Update to ' + key(fresh)]] : []
      return select(
        'needs',
        'Review ' + key(n.ref) + ' · ' + short(label(s, n.ref), 58),
        [[key(n.ref), 'Keep previous pin · unavailable'], ...update, ['', 'Drop this requirement']],
        key(n.ref),
      )
    })
    .join('')
  const rows =
    stale +
    choices
      .filter((r) => !moved.some((n) => n.ref.id === r.id))
      .map((r) => {
        const selected = prefill.find((n) => same(n.ref, r))
        return check(
          'needs',
          key(r) + ' · ' + short(label(s, r), 58),
          key(r),
          !!selected,
          !v.evaluate(r).ok && !selected ? 'disabled' : '',
        )
      })
      .join('')
  return group(
    'Required inputs · exact versions',
    scrollList(rows) +
      '<small>The current criteria and used parts are pinned automatically. Select other assumptions or accepted outputs here.</small>',
    prefill.length > 0,
  )
}
function pinNeeds(s, fd) {
  return selected(fd, 'needs')
    .filter(Boolean)
    .map((value) => {
      const r = parse(value)
      return { head: get(s, r).role === 'output' ? 'accepted' : 'current', ref: r }
    })
}
function routeOptions(s, p) {
  return Object.values(s.current)
    .map((r) => get(s, r))
    .filter((r) => r.owner === p && ['design', 'step'].includes(r.kind))
    .map((a) => [a.id, (a.kind === 'step' ? 'Step' : 'Design') + ' · ' + short(a.text, 67)])
}
function routeValue(s, anchor) {
  return { kind: current(s, anchor).kind === 'design' ? 'design' : 'work', anchor }
}
function lineagePreview(app, result) {
  if (result.error) return note(e(result.error) + ' ' + e(result.details.join(', ')), 'warn')
  const s = app.s,
    next = result.state,
    after = validity(next)
  const lost = [],
    samePins = [],
    renewed = []
  for (const [p, r] of Object.entries(s.heads)) {
    if (!r || !get(s, r).producer) continue
    const before = app.valid.evaluate(r),
      now = after.evaluate(r)
    if (before.ok && !now.ok) lost.push(title(s, p))
    if (before.ok && now.ok) samePins.push(title(s, p))
    if (!before.ok && now.ok) renewed.push(title(s, p))
  }
  const blocked = all(s, 'bet').filter(
    (b) => !settled(next, b.id) && betContext(s, b, app.valid).ok && !betContext(next, b, after).ok,
  )
  return (
    '<div class="preview-body"><b>After this change</b>' +
    (blocked.length
      ? '<p class="c-warn">Open Bets affected · ' +
        e(blocked.map((b) => title(s, b.problem.id) + ' / ' + b.id).join(', ')) +
        '</p>'
      : '') +
    (lost.length
      ? '<p class="c-warn">Needs review · ' + e(lost.join(' · ')) + '</p>'
      : '<p>No currently valid output becomes stale.</p>') +
    (samePins.length ? '<p class="c-good">Still usable · ' + e(samePins.join(' · ')) + '</p>' : '') +
    (renewed.length ? '<p>Restored · ' + e(renewed.join(', ')) + '</p>' : '') +
    '</div>'
  )
}

export const edits = {
  editModal(title, body, make, verb = 'Save changes', opts = {}) {
    const s = this.s
    const commandId = uid('cmd')
    this.modal(
      title,
      body + '<div id="impact-preview" aria-live="polite"></div>',
      async (fd) => {
        const c = make(fd)
        await this.change(c, { ...opts, commandId })
        if (opts.after) opts.after(c)
      },
      verb,
      opts.style ?? '',
      opts.hint ?? '',
    )
    const update = () => {
      const el = $('#impact-preview')
      if (!el || !this.picker.open) return
      const form = $('#panel form')
      if (!form.matches(':valid')) {
        el.innerHTML = ''
        return
      }
      try {
        const result = apply(s, make(new FormData(form)), s.version, commandId)
        el.innerHTML = opts.preview || result.error ? lineagePreview(this, result) : ''
      } catch (err) {
        el.innerHTML = note(e(err.message), 'warn')
      }
    }
    $('#panel form').addEventListener('input', () => {
      clearTimeout(this.latePreview)
      this.latePreview = setTimeout(update, 100)
    })
    update()
  },
  newProject(draft = {}) {
    this.modal(
      'New project',
      baseControls(draft.title, draft.objective, draft.criteria?.join('\n'), draft.hypothesis) + fileFields(),
      async (fd) => {
        const id = 'root',
          c = { op: 'init', id, ...baseValues(fd) }
        const existing = await startingPoint(fd)
        if (existing) c.baseline = existing
        const cmd = { command: c, commandId: draft.digest ? 'chat-' + draft.digest : uid('cmd') }
        replay([cmd])
        const doc = await create({ format: 'rse-trace/0.8', name: c.title, commands: [cmd] })
        this.adopt(doc)
        this.notify('Created a new project')
      },
      'Create project',
    )
    chooseFiles()
  },
  addIntent(r = ref(this.problem)) {
    const s = this.s,
      p = this.p,
      f = this.problem
    const optionsList = [
      ['note', 'Leave a suggestion'],
      ['challenge', 'Challenge a claim'],
      ['append', 'Extend the objective'],
      ['add', 'Add a required criterion'],
      ['edit', 'Revise a criterion'],
    ]
    const atOther = owner(s, r) !== p
    const initial = same(r, f) ? 'append' : 'note'
    const common =
      select(
        'mode',
        'How should this change the work?',
        atOther ? optionsList.slice(0, 2) : optionsList,
        initial,
      ) +
      '<div id="review-fields">' +
      refField(s, 'subject', 'Reviewed version', r) +
      '<div id="challenge-fields">' +
      refField(s, 'challenge', 'Suspend reliance on', r, (x) => x.type !== 'judgment' || x.kind === 'check') +
      '</div></div>' +
      '<div id="criterion-edit">' +
      select(
        'criterion',
        'Criterion',
        f.criteria.map((cid) => [cid, current(s, cid).text]),
      ) +
      '</div>' +
      area('text', 'Intent or observation', '', 4, 'Be specific about the behavior you want to see.') +
      '<div id="why">' +
      reason() +
      basisFields(s) +
      '</div>'
    const newId = uid('intent')
    this.editModal(
      'Add intent · ' + f.title,
      common,
      (fd) => {
        const mode = fd.get('mode'),
          text = str(fd, 'text')
        if (['challenge', 'note'].includes(mode)) {
          return {
            op: 'review',
            kind: 'feedback',
            id: newId,
            subject: parse(fd.get('subject')),
            text,
            ...(mode === 'challenge' ? { challenge: parse(fd.get('challenge')) } : {}),
          }
        }
        if (mode === 'edit')
          return revised(
            s,
            p,
            'anchor',
            { text, needs: current(s, fd.get('criterion')).needs },
            fd,
            s.current[fd.get('criterion')],
          )
        const patch =
          mode === 'add'
            ? { criteria: [...f.criteria, { id: newId, text }] }
            : { objective: f.objective + '\n' + text }
        return revised(s, p, 'formulation', patch, fd)
      },
      'Save intent',
      {
        preview: true,
        after: (c) => {
          if (c.op === 'review') this.navigate(owner(this.s, c.subject), 'intent')
          else this.navigate(p, 'controls')
        },
      },
    )
    const sync = () => {
      const mode = $('[name=mode]').value
      for (const [k, show] of [
        ['review-fields', ['note', 'challenge'].includes(mode)],
        ['challenge-fields', mode === 'challenge'],
        ['criterion-edit', mode === 'edit'],
        ['why', !['note', 'challenge'].includes(mode)],
      ]) {
        const el = $('#' + k)
        el.hidden = !show
        for (const x of $$('input,select,textarea', el)) x.disabled = !show
      }
      $('[name=text]').placeholder =
        mode === 'append'
          ? 'Add a requirement without losing the earlier intent…'
          : mode === 'edit'
            ? 'Write the complete revised criterion…'
            : 'What should change, and when?'
    }
    $('[name=mode]').onchange = sync
    sync()
  },
  editFormulation() {
    const s = this.s,
      f = this.problem
    const rows = f.criteria.map((k) => check('keep', current(s, k).text, k, true)).join('')
    this.editModal(
      'Edit intent',
      field('title', 'Problem title', f.title) +
        area('objective', 'Objective', f.objective, 4) +
        '<fieldset><legend>Keep these criteria</legend>' +
        rows +
        '</fieldset>' +
        area('extra', 'Additional criteria', '', 2, 'One new criterion per line.', false) +
        reason() +
        basisFields(s),
      (fd) =>
        revised(
          s,
          this.p,
          'formulation',
          {
            title: str(fd, 'title'),
            objective: str(fd, 'objective'),
            criteria: [
              ...selected(fd, 'keep'),
              ...lines(fd.get('extra')).map((text) => ({ id: uid('criterion'), text })),
            ],
          },
          fd,
        ),
      'Save formulation',
      { preview: true },
    )
  },
  editIdea(idea = null, proposal = null) {
    const s = this.s,
      p = this.p,
      h = idea ? current(s, idea) : this.h
    const owned = Object.values(s.bindings).filter((k) => k.parent === p && k.retention !== 'archived')
    const body =
      area('hypothesis', 'How might this work?', proposal?.hypothesis ?? (idea ? h.hypothesis : ''), 3) +
      (owned.length
        ? '<fieldset><legend>Child roles</legend>' +
          owned
            .map((child) =>
              select(
                'role-' + child.id,
                title(s, child.id),
                [
                  ['part', 'AND · required part'],
                  ['evidence', 'EVIDENCE · investigation'],
                  ['none', 'Outside this reduction'],
                ],
                h.parts.includes(child.id)
                  ? 'part'
                  : h.investigations.includes(child.id)
                    ? 'evidence'
                    : 'none',
              ),
            )
            .join('') +
          '</fieldset>'
        : '') +
      (idea ? reason() : '') +
      basisFields(s)
    const newId = uid('idea')
    this.editModal(
      idea ? 'Revise Idea' : 'New alternative Idea',
      body,
      (fd) => {
        const data = { hypothesis: str(fd, 'hypothesis'), parts: [], investigations: [] }
        for (const child of owned) {
          const use = fd.get('role-' + child.id)
          if (use !== 'none') data[use === 'part' ? 'parts' : 'investigations'].push(child.id)
        }
        return idea
          ? revised(s, p, 'idea', data, fd, ref(h))
          : { op: 'addIdea', id: newId, problem: p, ...data, basis: selected(fd, 'basis').map(parse) }
      },
      idea ? 'Save Idea revision' : 'Create alternative',
      {
        preview: true,
        after: (c) => {
          if (c.op === 'addIdea') this.alternatives()
        },
      },
    )
  },
  changeSelection(k) {
    const s = this.s,
      p = this.p,
      h = current(s, k, 'idea')
    this.editModal(
      'Select this Idea',
      note(e(h.hypothesis)) + reason() + basisFields(s),
      (fd) => revised(s, p, 'selection', { idea: ref(h) }, fd, s.selection[p]),
      'Select Idea',
      { preview: true },
    )
  },
  childForm(defaults = {}) {
    const s = this.s,
      p = this.p,
      opts = routeOptions(s, p)
    if (!opts.length) {
      this.modal(
        'Choose where work returns',
        note(
          'A child returns to a specific design element or plan step. Create a design destination first. The parent output will stay unchanged.',
        ) +
          area(
            'destination',
            'Design element',
            'Integrate compatible results into ' + this.problem.title + '.',
            2,
          ),
        async (fd) => {
          const b = s.bindings[p]
          const prior = b.spec ? current(s, b.spec) : null
          await this.change({
            op: 'revise',
            problem: p,
            kind: 'spec',
            expected: prior ? ref(prior) : null,
            content: prior?.content ?? { text: this.problem.objective },
            anchors: [
              ...(prior?.anchors.map((r) => r.id) ?? []),
              { id: uid('design'), text: str(fd, 'destination') },
            ],
            reason: 'Declare the destination for child results.',
          })
          this.childForm(defaults)
        },
        'Create destination and continue',
      )
      return
    }
    const nextId = uid('problem')
    const body =
      baseControls(defaults.title, defaults.objective, defaults.criterion, defaults.hypothesis) +
      select(
        'use',
        'Relationship',
        [
          ['part', 'AND · required part'],
          ['evidence', 'EVIDENCE · investigation'],
        ],
        defaults.use ?? 'part',
      ) +
      select('anchor', 'Return to', opts) +
      select('retention', 'Scope', [
        ['retained', 'Retained local work'],
        ['trial', 'Trial · visible in All'],
      ]) +
      field('reason', 'Reason for decomposition', 'Give this obligation its own checks and history.') +
      basisFields(s)
    this.editModal(
      'Add child Problem',
      body,
      (fd) => ({
        op: 'decompose',
        parent: p,
        id: nextId,
        ...baseValues(fd),
        expected: s.selection[p],
        returnTo: routeValue(s, fd.get('anchor')),
        use: fd.get('use'),
        retention: fd.get('retention'),
        reason: str(fd, 'reason'),
        basis: selected(fd, 'basis').map(parse),
      }),
      'Create child',
      { problem: nextId, tab: 'space', preview: true },
    )
  },
  member(kind, value) {
    const s = this.s,
      b = s.bindings[this.p]
    this.editModal(
      'Change ' + kind,
      (kind === 'route'
        ? select('route', 'Return destination', routeOptions(s, b.parent), b.returnTo.anchor)
        : note(
            e(
              kind === 'essential'
                ? value === 'yes'
                  ? 'Make this part essential.'
                  : 'Remove from the essential tree. Keep local history.'
                : 'Set retention to ' + value + '.',
            ),
          )) + reason(),
      (fd) =>
        revised(
          s,
          this.p,
          kind,
          kind === 'route'
            ? { returnTo: routeValue(s, fd.get('route')) }
            : { [kind]: kind === 'essential' ? value === 'yes' : value },
          fd,
        ),
      'Confirm change',
      { preview: true },
    )
  },
  control(role, proposal = null) {
    const s = this.s,
      p = this.p,
      b = s.bindings[p]
    const existing = b[role] ? current(s, b[role]) : null
    const kind = role === 'spec' ? 'design' : 'step'
    this.editModal(
      (existing ? 'Revise ' : 'Create ') + (kind === 'step' ? 'plan' : 'Spec'),
      area(
        'content',
        kind === 'step' ? 'Work order' : 'Intent, assumptions and design',
        existing ? textOf(existing) : this.problem.objective,
        4,
      ) +
        (existing?.anchors.length
          ? '<fieldset><legend>Keep existing elements</legend>' +
            existing.anchors.map((r) => check('keep', get(s, r).text, r.id, true)).join('') +
            '</fieldset>'
          : '') +
        area(
          'new',
          kind === 'step' ? 'New plan steps' : 'New design elements',
          proposal?.steps?.join('\n') ?? '',
          3,
          kind === 'step'
            ? 'One step per line. Set units and dependencies by editing each step.'
            : 'One return destination per line.',
          false,
        ) +
        reason() +
        dependencyFields(s, existing ? [existing.id] : [], existing?.needs ?? []) +
        basisFields(s),
      (fd) =>
        revised(
          s,
          p,
          role,
          {
            content: { text: fd.get('content') },
            anchors: [
              ...selected(fd, 'keep'),
              ...lines(fd.get('new')).map((text) => ({ id: uid(kind), kind, text })),
            ],
            needs: pinNeeds(s, fd),
          },
          fd,
          existing ? ref(existing) : null,
        ),
      'Save revision',
      { preview: true, tab: 'controls' },
    )
  },
  editAnchor(k = null, role = null) {
    const s = this.s,
      p = this.p,
      b = s.bindings[p],
      x = k ? current(s, k) : null
    const plan = x ? x.kind === 'step' : role === 'dag'
    const steps = dag(s, p).steps.filter((a) => a.id !== k)
    const body =
      area(
        'text',
        plan ? 'Plan step' : x?.kind === 'criterion' ? 'Criterion' : 'Design element',
        x?.text ?? '',
        3,
      ) +
      (plan
        ? select('unit', 'Unit', ['commit', 'pr', 'document', 'other'], x?.unit ?? 'commit') +
          (steps.length
            ? '<fieldset><legend>After these steps</legend>' +
              steps.map((a) => check('after', a.text, a.id, x?.after.includes(a.id))).join('') +
              '</fieldset>'
            : '')
        : '') +
      reason() +
      dependencyFields(s, k ? [k] : [], x?.needs ?? []) +
      basisFields(s)
    this.editModal(
      x ? 'Revise element' : 'Add element',
      body,
      (fd) => {
        const data = { text: str(fd, 'text'), needs: pinNeeds(s, fd) }
        if (plan) Object.assign(data, { unit: fd.get('unit'), after: selected(fd, 'after') })
        if (x) return revised(s, p, 'anchor', data, fd, ref(x))
        const a = current(s, b[role])
        return revised(
          s,
          p,
          role,
          { anchors: [...a.anchors.map((r) => r.id), { id: uid('anchor'), ...data }], content: a.content },
          fd,
          ref(a),
        )
      },
      'Save revision',
      { preview: true },
    )
  },
  betForm({ prior = null, feedbackId = null, after = null, seed = null } = {}) {
    const s = this.s,
      p = this.p,
      h = this.h,
      f = this.problem,
      old = this.timeline.attempts,
      bid = uid('bet')
    const priorChoice = prior ?? old.at(-1)?.bet.id ?? ''
    const causes = openFeedback(s)
    const diagnoses = all(s, 'judgment')
      .filter((j) => feedbackId && j.feedback === feedbackId)
      .map((j) => key(j))
    const optionsFor = all(s, 'bet')
      .filter((b) => b.problem.id === s.bindings[p].parent && !settled(s, b.id))
      .filter((b) => {
        const idea = get(s, b.idea)
        return [...idea.parts, ...idea.investigations].includes(p)
      })
    const inputs = dag(s, p).steps
    const body =
      note('Baseline ' + (this.head ? key(this.head) : 'empty') + ' · ' + e(short(h.hypothesis, 110))) +
      select(
        'purpose',
        'Purpose',
        [
          ['improvement', 'Improve this output'],
          ...(this.head ? [['reassessment', 'Reverify unchanged work']] : []),
          ['investigation', 'Answer a question'],
        ],
        relation(s, p) === 'evidence' ? 'investigation' : 'improvement',
      ) +
      area('hypothesis', 'What do you predict?', seed?.hypothesis ?? h.hypothesis, 2) +
      area('procedure', 'How will you check it?', seed?.procedure ?? '', 2) +
      '<fieldset><legend>Required observations</legend>' +
      f.criteria
        .map(
          (k, i) =>
            area('q' + i, 'Expected · ' + k, current(s, k).text, 2) +
            field('method' + i, 'Specific method', '', {
              required: false,
              placeholder: 'Use the procedure above',
            }),
        )
        .join('') +
      (h.parts.length
        ? '<div id="integration-fields">' +
          area('integration', 'Integrated behavior', '', 2, 'What must work across the combined parts?') +
          '</div>'
        : '') +
      area('addedchecks', 'Additional checks', '', 2, 'One extra expectation per line.', false) +
      '</fieldset>' +
      (old.length
        ? select(
            'prior',
            'Origin',
            [
              ['', 'Independent trial'],
              ...[...old]
                .reverse()
                .map((a) => [a.bet.id, 'Follow ' + a.bet.id + ' · ' + short(a.bet.hypothesis, 60)]),
            ],
            priorChoice,
          ) +
          field(
            'why',
            'Why another attempt?',
            feedbackId ? 'Address the reported mismatch.' : (seed?.why ?? ''),
          )
        : '') +
      (optionsFor.length
        ? select('parent', 'Contribute to an open parent', [
            ['', 'No intended parent Bet'],
            ...optionsFor.map((b) => [b.id, short(b.hypothesis, 70)]),
          ])
        : '') +
      (causes.length
        ? group(
            'Feedback for this Bet',
            causes
              .map((q) =>
                check(
                  'feedback',
                  short(q.text, 120),
                  q.id,
                  q.id === feedbackId || seed?.feedback?.includes(q.id),
                ),
              )
              .join(''),
            Boolean(feedbackId),
          )
        : '') +
      (inputs.length
        ? group('Planned steps', inputs.map((step) => check('steps', step.text, key(step))).join(''))
        : '') +
      dependencyFields(s, [s.bindings[p].output, ...f.criteria, p]) +
      basisFields(s, diagnoses) +
      group(
        'Record an allowance · optional',
        '<div class="pair">' +
          field('work', 'Work units', '', { type: 'number', required: false, attr: 'min="0" step="any"' }) +
          field('reviews', 'Reviews', '', { type: 'number', required: false, attr: 'min="0"' }) +
          '</div><small>Scientific quantities are descriptive. Agent calls have separate execution limits.</small>',
      )
    this.editModal(
      'Design a Bet',
      body,
      (fd) => {
        const previous = fd.get('prior')
        const origin = old.length
          ? previous
            ? { kind: 'follow-up', priorBet: previous, reason: str(fd, 'why') }
            : { kind: 'independent', reason: str(fd, 'why') }
          : { kind: 'initial' }
        const method = str(fd, 'procedure')
        const checks = f.criteria.map((k, i) => ({
          id: uid('check'),
          criterion: s.current[k],
          expectation: str(fd, 'q' + i),
          method: str(fd, 'method' + i) || method,
        }))
        if (fd.get('integration'))
          checks.push({
            id: uid('interaction'),
            expectation: str(fd, 'integration'),
            method,
            integration: true,
          })
        for (const expectation of lines(fd.get('addedchecks')))
          checks.push({ id: uid('observation'), expectation, method })
        const c = {
          op: 'openBet',
          id: bid,
          problem: p,
          purpose: fd.get('purpose'),
          hypothesis: str(fd, 'hypothesis'),
          procedure: method,
          origin,
          checks,
          inputs: pinNeeds(s, fd),
          feedback: selected(fd, 'feedback'),
          basis: selected(fd, 'basis').map(parse),
          plannedSteps: selected(fd, 'steps').map(parse),
        }
        if (fd.get('parent')) c.forParentBet = fd.get('parent')
        for (const k of ['work', 'reviews'])
          if (str(fd, k) !== '') {
            c.allowance ??= {}
            c.allowance[k] = Number(str(fd, k))
          }
        return c
      },
      after ? 'Open Bet and choose agents' : 'Open Bet',
      { bet: bid, tab: 'results', after },
    )
    $('[name=purpose]').onchange = (ev) => {
      if (!$('#integration-fields')) return
      const hide = ev.target.value === 'investigation'
      $('#integration-fields').hidden = hide
      $('[name=integration]').disabled = hide
    }
    $('[name=purpose]').dispatchEvent(new Event('change'))
  },
  outcomeForm(betId) {
    const s = this.s,
      b = once(s, betId, 'bet'),
      h = get(s, b.idea)
    const deliver = all(s, 'return').filter((r) =>
      (r.use === 'part' ? h.parts : h.investigations).includes(r.child),
    )
    const prior = all(s, 'evidence')
    const priorContent = b.baseline && b.purpose === 'reassessment' ? get(s, b.baseline).content : {}
    const list = deliver
      .map((r) => {
        const valid = this.valid.evaluate(ref(r))
        return check(
          'returns',
          title(s, r.child) +
            ' · ' +
            r.bet +
            ' · ' +
            (r.result ? key(r.result) : r.outcome) +
            ' · ' +
            (valid.ok ? 'Applicable' : valid.reason),
          r.id,
        )
      })
      .join('')
    const body =
      note(e(b.hypothesis)) +
      area(
        'candidate',
        'Candidate content · optional',
        priorContent.text ?? '',
        5,
        'Leave both fields empty for a failed attempt or a finding.',
        false,
      ) +
      field('snapshot', 'Immutable snapshot or commit', priorContent.snapshot ?? '', { required: false }) +
      area('observation', 'What happened?', '', 3) +
      area(
        'evidence',
        'Evidence text',
        '',
        3,
        'Copy what was observed. A passing verdict needs evidence.',
        false,
      ) +
      field('evidence-snapshot', 'Evidence snapshot', '', { required: false }) +
      (prior.length
        ? group(
            'Reuse previous evidence',
            scrollList(prior.map((r) => check('reuse', r.description + ' · ' + r.id, r.id)).join('')) +
              field('reuseReason', 'Why is it still applicable?', '', { required: false }),
          )
        : '') +
      (h.parts.length || h.investigations.length
        ? '<fieldset><legend>Actual Returns used</legend>' +
          note('Only required parts must be included for approval. Select the exact records you consumed.') +
          (list || '<p>No Returns yet. You can save an incomplete outcome.</p>') +
          '</fieldset>'
        : '') +
      dependencyFields(s, [
        s.bindings[b.problem.id].output,
        ...b.checks.map((q) => q.criterion?.id),
        b.problem.id,
      ]) +
      stepFields(s, b) +
      group(
        'Results document and costs',
        area('doc', 'Results Sheet note', '', 3, '', false) +
          '<div class="pair">' +
          field('work', 'Work spent', '', { type: 'number', required: false, attr: 'min="0" step="any"' }) +
          field('reviews', 'Review count', '', { type: 'number', required: false, attr: 'min="0"' }) +
          '</div>',
      )
    this.editModal(
      'Record outcome',
      body,
      (fd) => {
        const evidence = selected(fd, 'reuse')
        const c = {
          op: 'recordOutcome',
          id: uid('outcome'),
          bet: betId,
          observation: str(fd, 'observation'),
          evidence,
          usedReturns: selected(fd, 'returns'),
          actualSteps: [],
        }
        if (evidence.length) c.reuseReason = str(fd, 'reuseReason')
        if (str(fd, 'evidence') || str(fd, 'evidence-snapshot'))
          evidence.push({
            id: uid('evidence'),
            description: short(c.observation, 100),
            content: {
              ...(str(fd, 'evidence') ? { text: fd.get('evidence') } : {}),
              ...(str(fd, 'evidence-snapshot') ? { snapshot: str(fd, 'evidence-snapshot') } : {}),
            },
          })
        if (str(fd, 'candidate') || str(fd, 'snapshot'))
          c.candidate = {
            content: {
              ...(str(fd, 'candidate') ? { text: fd.get('candidate') } : {}),
              ...(str(fd, 'snapshot') ? { snapshot: str(fd, 'snapshot') } : {}),
            },
            needs: pinNeeds(s, fd),
          }
        c.actualSteps = readSteps(fd, b)
        if (
          c.candidate &&
          priorContent.uri &&
          priorContent.snapshot === c.candidate.content.snapshot &&
          priorContent.text === c.candidate.content.text
        )
          c.candidate.content.uri = priorContent.uri
        for (const k of ['work', 'reviews'])
          if (str(fd, k)) {
            c.spent ??= {}
            c.spent[k] = Number(fd.get(k))
          }
        if (str(fd, 'doc')) c.document = { text: fd.get('doc') }
        return c
      },
      'Record immutable outcome',
      { tab: 'results', bet: betId },
    )
  },
  judgeForm(k) {
    const s = this.s,
      q = once(s, k, 'check'),
      b = once(s, q.bet, 'bet'),
      o = outcome(s, b.id)
    const latest = effective(s, b.id).find((j) => j.check === k)
    this.editModal(
      latest ? 'Correct a verdict' : 'Judge a check',
      note('<b>' + e(q.expectation) + '</b><p>' + e(q.method) + '</p>') +
        '<h4>Observation</h4><p>' +
        e(o.observation) +
        '</p>' +
        (o.candidate
          ? group('Candidate · ' + key(o.candidate), previewContent(get(s, o.candidate).content))
          : '') +
        '<fieldset><legend>Evidence for this check</legend>' +
        (o.evidence
          .map((k) => {
            const ev = once(s, k, 'evidence')
            return check('evidence', ev.description, k, true) + previewContent(ev.content)
          })
          .join('') || 'No evidence on this outcome. A pass is unavailable.') +
        '</fieldset>' +
        (latest
          ? note('This will supersede ' + key(latest) + ' and reopen any output relying on it.', 'warn')
          : '') +
        select('verdict', 'Your verdict', [
          ['uncertain', 'Uncertain'],
          ['pass', 'Pass'],
          ['fail', 'Fail'],
        ]) +
        area('reason', 'What does the evidence establish?', '', 2),
      (fd) => ({
        op: 'review',
        kind: 'check',
        id: uid('judgment'),
        bet: b.id,
        candidate: o.candidate ?? null,
        check: k,
        verdict: fd.get('verdict'),
        evidence: selected(fd, 'evidence'),
        reason: str(fd, 'reason'),
        ...(latest ? { supersedes: latest.id } : {}),
      }),
      'Record verdict',
      { preview: !!latest },
    )
  },
  replaceBet(k) {
    const b = once(this.s, k, 'bet')
    const seed = {
      hypothesis: this.h.hypothesis,
      procedure: b.procedure,
      why: 'Recheck the current requirements against the updated context.',
    }
    this.betForm({ prior: k, seed })
  },
  windDown(k) {
    const b = once(this.s, k, 'bet')
    const reasons = betContext(this.s, b, this.valid).problems.join('. ')
    this.editModal(
      'Record stopped attempt',
      note(
        'This records a no-candidate outcome. Review the final disposition on the next screen. Any saved agent work remains available in Agents.',
        'warn',
      ) + area('observation', 'Reason for stopping', reasons, 3),
      (fd) => ({ op: 'recordOutcome', id: uid('outcome'), bet: k, observation: str(fd, 'observation') }),
      'Record and review settlement',
      { bet: k, tab: 'results', after: () => this.settleForm(k, 'supersede') },
    )
  },
  settleForm(k, preferred = null) {
    const s = this.s,
      b = once(s, k, 'bet'),
      o = outcome(s, k)
    const primary = {
      improvement: 'accept',
      reassessment: 'reverify',
      investigation: 'complete-investigation',
    }[b.purpose]
    const probe = {
      op: 'settleBet',
      id: uid('settlement'),
      bet: k,
      disposition: primary,
      approved: true,
      reason: 'Preview',
    }
    const possible = can(s, probe)
    const positive = {
      accept: 'Accept improvement',
      reverify: 'Reverify unchanged work',
      'complete-investigation': 'Complete investigation',
    }[primary]
    const body =
      this.runOrigin(o) +
      note(e(o.observation)) +
      (possible.ok
        ? note('The recorded checks support an explicit decision.', 'good')
        : note(e(possible.error) + ' ' + e(possible.details.join(', ')), 'warn')) +
      select(
        'disposition',
        'Disposition',
        [
          ...(possible.ok ? [[primary, positive]] : []),
          ['reject', 'Reject candidate'],
          ['unresolved', 'Leave unresolved'],
          ['supersede', 'Supersede this attempt'],
        ],
        preferred,
      ) +
      area('reason', 'Explain the decision', '', 3) +
      check(
        'approved',
        primary === 'accept'
          ? 'I judge this a meaningful improvement over the baseline.'
          : primary === 'reverify'
            ? 'I have checked the same content under the new requirements.'
            : 'I confirm the evidence answers the question.',
        'yes',
        false,
        'required',
      )
    this.editModal(
      'Settle Bet',
      body,
      (fd) => ({
        ...probe,
        disposition: fd.get('disposition'),
        reason: str(fd, 'reason'),
        approved: fd.has('approved'),
      }),
      'Record final decision',
      { preview: true },
    )
    const sync = () => {
      const input = $('[name=approved]')
      input.disabled = $('[name=disposition]').value !== primary
      input.parentNode.hidden = input.disabled
    }
    $('[name=disposition]').onchange = sync
    sync()
  },
  returnForm(k) {
    const s = this.s,
      b = once(s, k, 'bet'),
      p = s.bindings[b.problem.id],
      seal = settled(s, k),
      o = outcome(s, k)
    const a = current(s, p.returnTo.anchor)
    const accepted = ['accept', 'reverify'].includes(seal.disposition) && this.valid.evaluate(o.candidate).ok
    const use = relation(s, p.id) === 'evidence' ? 'evidence' : 'part'
    const opts = [
      ...(accepted
        ? [
            [use + '-accepted', 'Accepted ' + use + ' output'],
            [
              (use === 'part' ? 'evidence' : 'part') + '-accepted',
              'Accepted ' + (use === 'part' ? 'evidence' : 'part') + ' output',
            ],
          ]
        : []),
      ...(o.evidence.length ? [['evidence-finding', 'Finding for an investigation']] : []),
      ['part-unresolved', 'Unresolved part'],
      ['evidence-unresolved', 'Unresolved investigation'],
    ]
    this.editModal(
      'Return to ' + title(s, p.parent),
      note(e(a.text) + ' · ' + e(key(a))) +
        select('return', 'Use and outcome', opts) +
        (o.evidence.length
          ? '<fieldset><legend>Included observations</legend>' +
            o.evidence.map((k) => check('evidence', once(s, k).description, k, true)).join('') +
            '</fieldset>'
          : '') +
        note('The parent must still select this Return, verify the integration and make its own decision.'),
      (fd) => {
        const [use, outcome] = fd.get('return').split('-')
        return {
          op: 'returnResult',
          id: uid('return'),
          bet: k,
          destination: ref(a),
          use,
          outcome,
          evidence: selected(fd, 'evidence'),
          ...(outcome === 'accepted' ? { result: o.candidate } : {}),
        }
      },
      'Return result',
      { notice: 'Return recorded. The parent output did not change.' },
    )
  },
  decisionForm(fid) {
    const s = this.s,
      f = once(s, fid, 'judgment')
    const bets = all(s, 'bet').filter((b) => b.feedback.includes(fid))
    const eligible = bets.flatMap((b) => {
      const x = settled(s, b.id)
      if (x?.disposition === 'complete-investigation') return [ref(b)]
      if (['accept', 'reverify'].includes(x?.disposition)) {
        const result = outcome(s, b.id).candidate
        if (this.valid.evaluate(result).ok) return [result]
      }
      return []
    })
    this.editModal(
      'Diagnose or close feedback',
      note(e(f.text)) +
        select('disposition', 'Decision', [
          ['correct', 'Diagnose a correction'],
          ['investigate', 'Investigate'],
          ['dismiss', 'Dismiss with a reason'],
          ...(eligible.length ? [['resolved', 'Resolve against a verified result']] : []),
        ]) +
        refField(s, 'source', 'Source of the mismatch', f.challenge ?? f.subject) +
        (bets.length
          ? '<fieldset><legend>Corrective Bets</legend>' +
            bets.map((b) => check('bets', short(b.hypothesis, 85) + ' · ' + b.id, b.id, true)).join('') +
            '</fieldset>'
          : '') +
        (eligible.length
          ? select(
              'resolution',
              'Resolution when closing',
              eligible.map((r) => [key(r), key(r) + ' · ' + title(s, owner(s, r))]),
            )
          : note(
              'Resolving requires an accepted corrective result or completed investigation explicitly linked to this feedback.',
            )) +
        area('reason', 'Rationale', '', 3),
      (fd) => ({
        op: 'review',
        kind: 'decision',
        id: uid('decision'),
        subject: ref(f),
        source: parse(fd.get('source')),
        feedback: fid,
        disposition: fd.get('disposition'),
        correctiveBets: selected(fd, 'bets'),
        reason: str(fd, 'reason'),
        ...(fd.get('disposition') === 'resolved' ? { resolution: parse(fd.get('resolution')) } : {}),
      }),
      'Record decision',
      { preview: true },
    )
  },
  async handleEdit(act, v) {
    if (act === 'new') {
      this.newProject()
      return true
    }
    if (this.past) return false
    switch (act) {
      case 'add-intent':
        this.addIntent()
        break
      case 'feedback-ref':
        this.addIntent(parse(v))
        break
      case 'formulation':
        this.editFormulation()
        break
      case 'idea':
        this.editIdea()
        break
      case 'revise-idea':
        this.editIdea(v || this.h.id)
        break
      case 'select-idea':
        this.changeSelection(v)
        break
      case 'part':
        this.childForm()
        break
      case 'essential':
        this.member('essential', v)
        break
      case 'retain':
        this.member('retention', v)
        break
      case 'route':
        this.member('route')
        break
      case 'control':
        this.control(v)
        break
      case 'anchor':
        this.editAnchor(v)
        break
      case 'new-anchor':
        this.editAnchor(null, v)
        break
      case 'bet':
        this.betForm()
        break
      case 'follow':
        this.betForm({ prior: v })
        break
      case 'correct':
        this.betForm({ feedbackId: v })
        break
      case 'outcome':
        this.outcomeForm(v)
        break
      case 'judge':
        this.judgeForm(v)
        break
      case 'replace-bet':
        this.replaceBet(v)
        break
      case 'stop-attempt':
        this.windDown(v)
        break
      case 'settle':
        this.settleForm(v)
        break
      case 'return':
        this.returnForm(v)
        break
      case 'decision':
        this.decisionForm(v)
        break
      case 'json':
        this.editModal(
          'Advanced command',
          note('One explicit v0.8 operation. All normal checks still apply.') +
            area(
              'json',
              'Command JSON',
              JSON.stringify(
                { op: 'review', kind: 'feedback', id: uid('note'), subject: ref(this.problem), text: '' },
                null,
                2,
              ),
              12,
            ),
          (fd) => JSON.parse(fd.get('json')),
          'Apply command',
          { preview: true },
        )
        break
      default:
        return false
    }
    return true
  },
}
