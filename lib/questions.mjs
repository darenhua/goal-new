/** A coordinator can ask. Only an operator can commit an answer. The
 * question and the operator's reply travel with every project export. */
import { ensure, key, same, string } from './records.mjs'
import { openFeedback } from './validity.mjs'

// Speaker labels must never be writable by the client. Preserve simple
// single-line historical questions exactly, including their punctuation.
export function questionText(value) {
  ensure(
    !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]|(?:operator|coordinator)\s*[:·]/iu.test(
      string(value, 'Question').normalize('NFKC'),
    ),
    'The question must occupy one line and cannot contain role labels',
  )
  return value
}
export function questionTargets(p) {
  const targets = [p.formulation, p.idea, ...p.criteria]
  for (const branch of [...p.ancestors, ...p.children]) targets.push(branch.problem, ...branch.criteria)
  return [...new Set(targets.map(key))]
}

const replyId = (job) => 'reply-' + job.id
const prefix = (job) =>
  'Coordinator · ' +
  job.id +
  ' · turn ' +
  job.question.turn +
  ' · ' +
  key(job.question.subject) +
  '\n' +
  job.question.text +
  '\n\nOperator · '

export function replyTo(job, answer) {
  ensure(job.question && job.ended && job.status === 'question', 'Choose a completed question')
  questionText(job.question.text)
  return {
    op: 'review',
    kind: 'feedback',
    id: replyId(job),
    subject: job.question.subject,
    text: prefix(job) + string(answer, 'Answer').trim(),
  }
}

export function answered(s, job) {
  if (!job?.question) return null
  const record = s.records[replyId(job)]?.[0]
  if (
    record?.kind !== 'feedback' ||
    !same(record.subject, job.question.subject) ||
    !record.text.startsWith(prefix(job))
  )
    return null
  return {
    id: record.id,
    text: record.text.slice(prefix(job).length),
    open: openFeedback(s).some((f) => f.id === record.id),
  }
}
