import { get, once } from '../lib/records.mjs'
import { e, short, group, pre, badge, note } from './common.mjs'

/** A worker's prose often predates the check. Lead with the recorded
 * observation. Keep the entire original description available for audit. */
export function observed(s, o, details = false, limit = 200) {
  const raw = o?.observation ?? 'No outcome recorded yet.'
  const fallback = () => '<p>' + e(details ? raw : short(raw, limit)) + '</p>'
  if (!o?.source || !o.candidate) return fallback()
  let data
  try {
    const id = o.source.run + '-record'
    if (!o.evidence.includes(id)) return fallback()
    data = JSON.parse(once(s, id, 'evidence').content.text)
    if (
      !data.snapshot ||
      data.snapshot !== get(s, o.candidate).content.snapshot ||
      data.source.context !== o.source.context
    )
      return fallback()
  } catch {
    return fallback()
  }
  const { check, review, practice } = data
  const result = practice?.reply
  const tests =
    check && data.checkedFiles === data.snapshot
      ? badge(
          (data.runtime === 'node' ? 'Node' : 'Python') + ' · ' + check.status,
          check.status === 'passed' ? 'good' : 'warn',
        )
      : badge('No verified check', 'warn')
  const external = result
    ? badge(
        'HTTP · ' + (result.confirmed ? 'confirmed' : 'mismatch ' + (result.errors ?? []).join(', ')),
        result.confirmed ? 'good' : 'warn',
      )
    : ''
  const verdict = review
    ? badge('Reviewer · ' + review.verdict, review.verdict === 'pass' ? 'good' : 'warn')
    : badge('No agent review')
  const printout = check?.output?.trim()
  const snippet = printout ? pre(details ? printout : short(printout, limit)) : ''
  return (
    '<div class="actions">' +
    tests +
    external +
    verdict +
    (data.question ? badge('Paused with a question', 'warn') : '') +
    '</div>' +
    (data.question && details
      ? note(
          '<b>Coordinator question</b><p>' +
            e(data.question.text) +
            '</p>' +
            (data.questionReason ? '<b>Operator decision</b><p>' + e(data.questionReason) + '</p>' : ''),
          'warn',
        )
      : '') +
    snippet +
    (details
      ? (review ? '<p>' + e(review.reason) + '</p>' : '') + group('Original run description', pre(raw))
      : '')
  )
}
