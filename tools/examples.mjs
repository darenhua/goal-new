import { Author, R, required } from './author.mjs'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { restore } from '../lib/core.mjs'

function direct() {
  const a = new Author(
    'One counter',
    'A direct improvement and a follow-up. No specification document or plan is required.',
  )
  a.init(
    'One counter',
    'Let a barista count orders in a single tap.',
    'Every tap adds one.',
    'Keep one integer in memory.',
  )
    .open('app', 'tap', 'A tap changes 0 to 1.', 'Tap once and read the count.')
    .observe('tap', 'let count=0; function tap(){return ++count}', '0 → 1 on one tap.')
    .judge('tap')
    .finish('tap')
    .mark('First improvement', 'A single check and judgment establish the first output.', 'app', 'tap')
    .note('new-shift', a.s.heads.app, 'Can we clear it for the next shift?')
    .diagnose('shift', 'new-shift', R('app'), 'The objective needs a separate reset action.')
    .change(
      'app',
      'formulation',
      {
        objective: 'Count orders in one tap and start each shift at zero.',
        criteria: ['contract', { id: 'reset', text: 'Reset clears the count.' }],
      },
      'Add the reset requirement',
      [R('new-shift'), R('shift')],
    )
    .mark('New intent', 'The first acceptance remains in history. The updated criterion needs new proof.')
    .pass(
      'app',
      'clear',
      'let count=0; function tap(){return ++count} function reset(){return count=0}',
      'A tap adds one and reset clears it.',
      'Tap twice, reset, then tap again.',
      '0 → 1 → 2 → 0 → 1.',
      { prior: 'tap', why: 'Support the next shift', feedback: ['new-shift'], basis: [R('shift')] },
    )
    .resolve('new-shift', ['clear'], 'The reset action cleared two orders without changing tap behavior.')
    .mark(
      'Carry the work forward',
      'Two accepted versions, with the earlier candidate as the new baseline.',
      'app',
      'clear',
    )
  return a
}

function frame(a, key = 'Use a key to keep the correct count.', idea = 'Keep counts by row position.') {
  a.init(
    'Drink counter',
    'Keep each order with the drink the customer chose.',
    'Tea and Coffee show the right counts throughout the tested journey.',
    'Combine identity, display and increment.',
  )
    .design()
    .part(
      'app',
      'identity',
      'Drink identity',
      'Decide which order count belongs to which drink.',
      key,
      idea,
      { criterionId: 'key', essential: true, idea: 'position' },
    )
    .part(
      'app',
      'display',
      'Display',
      'Render the count for the chosen key.',
      'Each label shows its own count.',
      'Look up the displayed key.',
      { essential: true },
    )
    .part(
      'app',
      'increment',
      'Increment',
      'Apply one order at a time.',
      'Each click adds exactly one.',
      'Add one to a numeric value.',
      { essential: true },
    )
  return a
}

const plus = 'export const increment = n => n + 1'
const display = 'export const display = (row, counts, key) => counts[key(row)] ?? 0'
const stable = 'export const key = drink => drink.id'
const existing = ['id-b1-return', 'display-b1-return', 'increment-b1-return']
const calc = (a, parent) =>
  a.pass('increment', 'increment-b1', plus, 'A click adds one.', 'Evaluate 0 and 3.', '0 → 1 and 3 → 4.', {
    forParentBet: parent,
  })
function show(a, parent, feedback = [], prior = null) {
  const s = a.s
  return a.pass(
    'display',
    prior ? 'display-b2' : 'display-b1',
    display,
    'Labels and counts agree.',
    'Read each count after the current identity test.',
    'Tea 3, Coffee 1. Each label keeps its own count.',
    {
      forParentBet: parent,
      feedback,
      basis: feedback.map((f) => R(f)),
      inputs: [required(s.current.key), required(s.heads.identity, 'accepted')],
      ...(prior ? { prior, purpose: 'reassessment', why: 'Repeat display checks on the new identity.' } : {}),
    },
  )
}
function assembled(a, bet, returns, code, observed) {
  return a.observe(bet, code, observed, { returns }).judge(bet).finish(bet)
}
function nested() {
  const a = frame(
    new Author(
      'Drink counter · evolution',
      'One parent improvement takes three identity attempts. A later import requirement adds two local Problems and reuses increment.',
    ),
    'Moving or renaming a drink preserves its orders.',
  )
  a.design('identity', 'The chosen key must preserve a drink through edits.')
    .idea('identity', 'barcode', 'Scan a barcode for every order.')
    .select('identity', 'position', 'Keep the interface usable without a scanner.')
    .part(
      'identity',
      'probe',
      'Swap study',
      'Reveal the intended meaning of a reorder.',
      'The test distinguishes positions and identities.',
      'Compare a swap with unequal counts.',
      { use: 'evidence' },
    )
    .open(
      'app',
      'app-b1',
      'Counts stay attached to their drinks.',
      'Enter Tea 3 and Coffee 1, swap the rows, then rename Tea.',
    )
    .mark(
      'A parent Bet opens',
      'Three required parts. Position is the opening identity hypothesis.',
      'app',
      'app-b1',
    )
    .open('identity', 'id-b1', 'A row index will survive editing.', 'Swap two rows.', {
      forParentBet: 'app-b1',
    })
    .observe('id-b1', 'export const key = (_,index) => index', 'After the swap Coffee has 3 and Tea has 1.')
    .judge('id-b1', 'fail')
    .finish('id-b1', 'reject', 'The integer index denotes the position.')
    .open(
      'probe',
      'probe-b1',
      'Swapping rows will decide whether positions work.',
      'Compare the two counts after a swap.',
      { purpose: 'investigation' },
    )
    .observe('probe-b1', null, 'Position keys are falsified by the first unequal swap.')
    .judge('probe-b1')
    .finish('probe-b1', 'complete-investigation', 'The swap answered the question.')
    .deliver('probe-b1', 'evidence', 'finding')
    .idea('identity', 'name', 'Use the displayed name.', true, [], ['probe'], [R('probe-b1-return')])
    .open('identity', 'id-b2', 'Drink names are stable.', 'Rename Tea to Chai.', {
      prior: 'id-b1',
      why: 'The row index failed on swap.',
      basis: [R('probe-b1-return')],
      forParentBet: 'app-b1',
    })
    .observe('id-b2', 'export const key = drink => drink.name', 'Chai shows zero after renaming Tea.', {
      returns: ['probe-b1-return'],
    })
    .judge('id-b2', 'fail')
    .finish('id-b2', 'reject', 'Names can change too.')
    .mark(
      'Two local failures',
      'The parent is still open. Neither failed candidate became an accepted part.',
      'identity',
      'id-b2',
    )
    .idea('identity', 'stable', 'Assign each drink a stable ID.', true, [], ['probe'], [R('id-b2-j0')])
    .pass(
      'identity',
      'id-b3',
      stable,
      'Renaming or swapping keeps the key.',
      'Swap and rename Tea to Chai.',
      'Drink 7 remains drink 7 for both actions.',
      {
        prior: 'id-b2',
        why: 'Names are editable.',
        forParentBet: 'app-b1',
        basis: [R('probe-b1-return')],
        inputs: [required(a.s.current.key)],
      },
    )
  show(a, 'app-b1')
  calc(a, 'app-b1')
  assembled(
    a,
    'app-b1',
    ['id-b3-return', ...existing.slice(1)],
    [stable, display, plus].join('\n'),
    'Coffee 1, Chai 3 after swapping and renaming.',
  )
    .mark(
      'One integrated improvement',
      'The planned child used position. The actual contribution came from the third attempt.',
      'app',
      'app-b1',
    )
    .note('import-note', a.s.heads.app, 'Imported drinks must keep their IDs after a saved list is reopened.')
    .diagnose('import-cause', 'import-note', a.s.current.key, 'Identity is only stable inside one session.')
    .change(
      'identity',
      'anchor',
      { expected: a.s.current.key, text: 'Swaps, renames and import preserve a persistent ID.' },
      'Extend the identity contract',
      [R('import-note'), R('import-cause')],
    )
    .mark(
      'A new requirement',
      'Identity, display and the integrated output now need review. Increment still applies.',
      'identity',
    )
  const reason = { feedback: ['import-note'], basis: [R('import-cause')] }
  a.part(
    'identity',
    'migration',
    'Key migration',
    'Restore a saved key on load.',
    'A round trip keeps the ID.',
    'Use stored IDs when present.',
    { basis: reason.basis },
  )
    .part(
      'app',
      'compatibility',
      'Import compatibility',
      'Ensure imports preserve visible counts.',
      'Loading the same list twice keeps each count.',
      'Replay the import in a clean session.',
      { basis: reason.basis },
    )
    .open('app', 'app-b2', 'Counts survive saving and importing.', 'Export, load, swap and rename.', {
      prior: 'app-b1',
      why: 'Meet the new import requirement.',
      ...reason,
    })
    .open(
      'identity',
      'id-b4',
      'Stable keys survive import.',
      'Round trip the keys and repeat the edit test.',
      { prior: 'id-b3', forParentBet: 'app-b2', ...reason, inputs: [required(a.s.current.key)] },
    )
    .pass(
      'migration',
      'migration-b1',
      'export const load = saved => JSON.parse(saved)',
      'Persisted key 7 remains 7.',
      'Serialize and restore drink 7.',
      'Key 7 was restored.',
      { forParentBet: 'id-b4', ...reason },
    )
    .observe(
      'id-b4',
      stable + '\nexport const load = saved => JSON.parse(saved)',
      'The key stays 7 after both edits and reload.',
      { returns: ['migration-b1-return'] },
    )
    .judge('id-b4')
    .finish('id-b4')
    .deliver('id-b4')
    .pass(
      'compatibility',
      'compat-b1',
      'export const save = rows => JSON.stringify(rows)',
      'Two loads agree.',
      'Save and compare two results.',
      'Two independent loads returned Chai 3, Coffee 1.',
      { forParentBet: 'app-b2', ...reason },
    )
  show(a, 'app-b2', ['import-note'], 'display-b1')
  assembled(
    a,
    'app-b2',
    ['id-b4-return', 'display-b2-return', 'increment-b1-return', 'compat-b1-return'],
    [
      stable,
      display,
      plus,
      'export const save = rows => JSON.stringify(rows)',
      'export const load = saved => JSON.parse(saved)',
    ].join('\n'),
    'Loaded, swapped and renamed. Chai 3, Coffee 1. Another tap yields Chai 4.',
  )
    .resolve(
      'import-note',
      ['id-b4', 'app-b2'],
      'The integrated version retained counts across a save and import.',
    )
    .mark(
      'Work compounds',
      'Migration feeds identity, display was reverified and increment is shared by both versions.',
      'app',
      'app-b2',
    )
  for (const [bet, opts, why] of [
    ['id-explore', {}, 'Compare a separate random ID scheme.'],
    ['id-a', { prior: 'id-b3' }, 'Explore a namespaced ID.'],
    ['id-b', { prior: 'id-b3' }, 'Explore a server ID.'],
  ]) {
    a.open('identity', bet, 'Check an alternative ID.', why, { ...opts, why })
      .observe(bet, null, 'No import fixture supplied yet.', { evidence: [] })
      .finish(bet, 'unresolved', 'This trial has no complete implementation.')
  }
  a.mark(
    'Branch without rewriting',
    'Two more follow-ups share an earlier attempt. One trial is independent. Neither changed the integrated head.',
    'identity',
  )
  return a
}

function correction() {
  const a = frame(
    new Author(
      'Drink counter · correction',
      'Trace a user challenge to the exact criterion, verify the unchanged display and integrate a repaired identity.',
    ),
    'A fixed list keeps counts by name.',
    'Use the current drink name.',
  )
  a.change(
    'app',
    'dag',
    {
      id: 'steps',
      content: { text: 'Implement the counter.' },
      anchors: [
        { id: 'implement', text: 'Implement the parts.', unit: 'commit' },
        { id: 'bundle', text: 'Integrate the counter.', unit: 'pr', after: ['implement'] },
      ],
    },
    'Separate build from integration',
  )
    .open('app', 'app-b1', 'The fixed menu counts correctly.', 'Tap Tea three times, then Coffee once.', {
      plannedSteps: [R('implement'), R('bundle')],
    })
    .pass(
      'identity',
      'id-b1',
      'export const key = d => d.name',
      'A fixed name identifies the drink.',
      'Read the key twice.',
      'Tea → Tea on both reads.',
      { forParentBet: 'app-b1', inputs: [required(a.s.current.key)] },
    )
  show(a, 'app-b1')
  calc(a, 'app-b1')
  a.observe(
    'app-b1',
    'export const key = d => d.name\n' + display + '\n' + plus,
    'Tea 3 and Coffee 1 on the fixed menu.',
    {
      returns: existing,
      actualSteps: [
        { planned: R('implement'), realized: { text: 'Parts implemented.' } },
        { planned: R('bundle'), realized: { text: 'Fixed menu check passed.' } },
      ],
    },
  )
    .judge('app-b1')
    .finish('app-b1')
    .mark('Old contract', 'Every part applies to a fixed menu.', 'app', 'app-b1')
    .note(
      'rename',
      a.s.heads.app,
      'Tea loses three orders when renamed to Chai. The count should follow the drink.',
      R('key'),
    )
    .diagnose('key-cause', 'rename', R('key'), 'The name is mutable. The display relies on that key too.')
    .mark('Challenge the key', 'Three results are suspended. Increment still works.', 'identity')
    .change(
      'identity',
      'anchor',
      { expected: R('key'), text: 'Use a stable drink ID across swap and rename.' },
      'Clarify identity',
      [R('rename'), R('key-cause')],
    )
    .design('identity')
    .part(
      'identity',
      'migration',
      'Migrate names',
      'Recover counts saved by name.',
      'Historical orders keep their keys.',
      'Map each name to its durable ID.',
      { basis: [R('key-cause')] },
    )
    .idea(
      'identity',
      'durable',
      'Use a stable identifier after migration.',
      true,
      ['migration'],
      [],
      [R('key-cause')],
    )
  const fix = { feedback: ['rename'], basis: [R('key-cause')] }
  a.open(
    'app',
    'app-b2',
    'Counts follow drinks through swap and rename.',
    'Swap, rename, then increment Chai.',
    {
      prior: 'app-b1',
      why: 'Repair the reported loss.',
      ...fix,
      plannedSteps: [R('implement'), R('bundle')],
    },
  )
    .open('identity', 'id-b2', 'The identity survives both edits.', 'Compare keys after swap and rename.', {
      prior: 'id-b1',
      ...fix,
      forParentBet: 'app-b2',
      inputs: [required(a.s.current.key)],
    })
    .pass(
      'migration',
      'migrate',
      'const migrate=(menu,counts)=>Object.fromEntries(menu.map(d=>[d.id,counts[d.name]]))',
      'The count survives migration.',
      'Map Tea to ID 7.',
      'ID 7 has three orders.',
      { forParentBet: 'id-b2', ...fix },
    )
    .observe('id-b2', stable, 'Swapping and renaming both keep ID 7.', { returns: ['migrate-return'] })
    .judge('id-b2')
    .finish('id-b2')
    .deliver('id-b2')
    .mark('Repair identity', 'The parent has no new acceptance. Display still pins the old key.', 'display')
  show(a, 'app-b2', ['rename'], 'display-b1')
  a.observe('app-b2', [stable, display, plus].join('\n'), 'Coffee 1, Chai 3. Tap Chai and it reaches 4.', {
    returns: ['id-b2-return', 'display-b2-return', 'increment-b1-return'],
    actualSteps: [
      { planned: R('implement'), realized: { text: 'Key migration' } },
      { realized: { text: 'Extra regression example' } },
      {
        planned: R('bundle'),
        realized: { text: 'Integrated the saved menu and checked both interactions.' },
      },
    ],
  })
    .judge('app-b2')
    .finish('app-b2')
    .resolve(
      'rename',
      ['id-b2', 'display-b2', 'app-b2'],
      'The swap and rename tests passed on the integrated result.',
    )
    .mark(
      'Resolve on the integrated version',
      'The original plan is unchanged. Increment was reused, display was reverified.',
      'app',
      'app-b2',
    )
  return a
}

function design() {
  const a = new Author(
    'Evidence design',
    'Retain a local design without adding a permanent product responsibility.',
  )
  a.init(
    'Counter evidence',
    'Make a mismatch reproducible.',
    'Show each action and count.',
    'Save an observation for each tap.',
  )
    .design()
    .part(
      'app',
      'study',
      'Evidence format',
      'Compare screenshots and event tables.',
      'The format names the action and the count.',
      'Use a before and after table.',
      { use: 'evidence', retention: 'trial' },
    )
    .pass(
      'study',
      'format',
      'action | before | after',
      'The table will show which action changed the count.',
      'Compare two examples.',
      'A row names both the tap and its result.',
    )

    .change('study', 'retention', { retention: 'retained' }, 'Keep the comparison for the next review.')
    .mark('Retain a local design', 'The essential tree still contains just the root.', 'study', 'format')
    .change(
      'app',
      'spec',
      {
        content: { text: 'Record a row for each action with its before and after values.' },
        anchors: ['app-design-slot'],
      },
      'Adopt the returned format',
      [R('format-return')],
    )
    .open('app', 'use-table', 'A reader can locate the changed count.', 'Follow each row.', {
      basis: [R('format-return')],
    })
    .observe('use-table', 'tap | 0 | 1', 'The first tap moves the count from zero to one.', {
      returns: ['format-return'],
    })
    .judge('use-table')
    .finish('use-table')
    .mark(
      'Adopt explicitly',
      'The return informed a manual Spec edit. It never acted as a required part.',
      'app',
      'use-table',
    )
  return a
}
function replan() {
  const a = new Author(
    'Plan deviation',
    'An extra commit is observed before a person chooses to revise the plan.',
  )
  a.init('Menu import', 'Restore a saved order list.', 'Keep IDs through import.', 'Parse saved JSON.')
    .change(
      'app',
      'dag',
      {
        content: { text: 'Reader, then integration.' },
        anchors: [
          { id: 'read', text: 'Read the file.', unit: 'commit' },
          { id: 'ship', text: 'Integrate the reader.', unit: 'pr', after: ['read'] },
        ],
      },
      'Publish the first work order',
    )
    .open('app', 'attempt', 'A JSON reader is enough.', 'Read an older file.', {
      plannedSteps: [R('read'), R('ship')],
    })
    .observe('attempt', 'JSON.parse(input)', 'Legacy records lack IDs.', {
      actualSteps: [
        { planned: R('read'), realized: { text: 'Parser' } },
        { planned: R('read'), realized: { text: 'Separate input guard' }, changed: true },
        { realized: { text: 'Unexpected migration spike' } },
      ],
    })
    .judge('attempt', 'fail')
    .finish('attempt', 'reject', 'Missing ID migration.')
    .mark(
      'Plan diverged',
      'One split step, a change, an extra step and an unrealized integration.',
      'app',
      'attempt',
    )
    .change(
      'app',
      'dag',
      {
        content: { text: 'Migrate legacy IDs before integration.' },
        anchors: [
          'read',
          { id: 'move', text: 'Restore missing IDs.', unit: 'commit', after: ['read'] },
          { id: 'ship', text: 'Integrate with legacy data.', unit: 'pr', after: ['move'] },
        ],
      },
      'The old plan omitted migration',
      [R('attempt-obs')],
    )
    .mark('A deliberate replan', 'The original step and evidence remain inspectable.', 'app', 'attempt')
    .note('open-question', a.s.current.move, 'If a file has duplicate names, which record wins?')
  return a
}

export const examples = { direct, nested, correction, design, replan }
if (process.argv[1] === fileURLToPath(import.meta.url))
  for (const [key, make] of Object.entries(examples)) {
    const a = make()
    restore(a.s)
    writeFileSync(
      new URL('../examples/' + key + '.json', import.meta.url),
      JSON.stringify(a.export(), null, 2) + '\n',
    )
    console.log(key, a.s.version, 'commits')
  }
