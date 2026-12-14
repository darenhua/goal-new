/** A worker chooses the semantics. The controller owns one Boolean per
 * publicly named choice. It can only change the flags a review discloses.
 * Pure text assembly. Nothing from the model is executed in this process. */
import { ensure, unique } from '../lib/records.mjs'
const prefix = 'INTENT_ALT = '
export function switches(choices, attempts = []) {
  const ids = unique(choices.map((row) => row.id))
  ensure(
    ids.length > 0 && ids.every((id) => typeof id === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,49}$/.test(id)),
    'Expect simple public choice names',
  )
  const changed = new Set()
  for (const attempt of attempts) {
    ensure(
      attempt.reply.confirmed === false && Array.isArray(attempt.reply.errors),
      'Need a disclosed rejection',
    )
    for (const id of unique(attempt.reply.errors)) {
      ensure(ids.includes(id), 'Unknown disclosure')
      if (changed.has(id)) changed.delete(id)
      else changed.add(id)
    }
  }
  return Object.fromEntries(ids.map((id) => [id, changed.has(id)]))
}
export function header(values) {
  return (
    prefix +
    '{' +
    Object.entries(values)
      .map(([id, alt]) => JSON.stringify(id) + ': ' + (alt ? 'True' : 'False'))
      .join(', ') +
    '}\n'
  )
}
export function assembleAlternative(choices, attempts, body = null) {
  const flags = switches(choices, attempts)
  const changed = attempts.at(-1)?.reply.errors ?? []
  if (attempts.length) {
    ensure(body === null, 'A correction cannot replace the implementation')
    const original = header(switches(choices, attempts.slice(0, -1)))
    const source = attempts.at(-1).source
    ensure(source.startsWith(original), 'Unexpected initial choice binding')
    body = source.slice(original.length)
  }
  ensure(typeof body === 'string' && body.length > 0, 'Missing worker implementation')
  return { flags, changed, body, source: header(flags) + body }
}
