import { get } from '../lib/records.mjs'
import { area, check, group, lines } from './common.mjs'

export function stepFields(s, bet) {
  return group(
    'Actual work and deviations',
    bet.plannedSteps
      .map(
        (r, i) =>
          area(
            'step' + i,
            get(s, r).text,
            '',
            2,
            'One realized change per line. Multiple lines record a split.',
            false,
          ) + check('changed' + i, 'Work differed from this plan'),
      )
      .join('') + area('extras', 'Unplanned work', '', 2, 'One change per line.', false),
  )
}

export function readSteps(fd, bet) {
  const steps = []
  for (const [i, r] of bet.plannedSteps.entries())
    for (const text of lines(fd.get('step' + i)))
      steps.push({ planned: r, realized: { text }, changed: fd.has('changed' + i) })
  for (const text of lines(fd.get('extras'))) steps.push({ realized: { text } })
  return steps
}
