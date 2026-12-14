import { ensure } from './records.mjs'
/** Only post-run reporting imports hidden grade comparisons. */
export function tally(rows, arm) {
  const results = rows.map((row) => row[arm])
  const sum = (fn) => results.reduce((a, r) => a + fn(r), 0)
  return {
    wins: sum((r) => Number(r.success)),
    first: sum((r) => Number(r.attempts[0]?.reply.confirmed ?? false)),
    tokens: sum((r) => r.tokens),
    withheld: sum((r) => Number(Boolean(r.withheld))),
    lateTokens: sum((r) => r.lateTokens ?? 0),
    seconds: sum((r) => r.seconds ?? 0),
    reviews: sum((r) => r.attempts.length),
    fixes: sum((r) => r.fixes),
    regressions: sum((r) => r.regressions),
    incomplete: results.some((r) => r.incomplete),
    overCap: sum((r) => Number(r.overCap)),
  }
}
export function pairedSummary(rows) {
  ensure(rows.length && rows.every((r) => r.team && r.direct), 'Incomplete paired comparison')
  const team = tally(rows, 'team'),
    direct = tally(rows, 'direct')
  const names = (a, b) =>
    rows.filter((r) => r.team.success === a && r.direct.success === b).map((r) => r.resource)
  return {
    team,
    direct,
    both: names(true, true),
    neither: names(false, false),
    teamOnly: names(true, false),
    directOnly: names(false, true),
    ratio: team.incomplete || direct.incomplete || !direct.tokens ? null : team.tokens / direct.tokens,
  }
}
