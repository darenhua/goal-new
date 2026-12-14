/** Realizing Intent, Theorem 1. The matrix is a supplied finite set of policies
 * and possible environments. Entries are exact conditional success rates.
 * The exposed lower and upper certificates solve this finite problem only.
 */
import { ensure } from './records.mjs'

const abs = (n) => (n < 0n ? -n : n)
function fraction(num, den = 1n) {
  ensure(den !== 0n, 'Zero denominator')
  if (den < 0n) {
    num = -num
    den = -den
  }
  let a = abs(num),
    b = den
  while (b) [a, b] = [b, a % b]
  return [num / a, den / a]
}
const zero = [0n, 1n],
  one = [1n, 1n]
const sub = ([n, d], [k, t]) => fraction(n * t - k * d, d * t)
const add = ([n, d], [k, t]) => fraction(n * t + k * d, d * t)
const mul = ([n, d], [k, t]) => fraction(n * k, d * t)
const divide = ([n, d], [k, t]) => fraction(n * t, d * k)
const cmp = ([n, d], [k, t]) => Math.sign(Number(n * t - k * d))
const exact = ([n, d]) => (d === 1n ? String(n) : String(n) + '/' + String(d))
const number = ([n, d]) => Number((n * 10n ** 17n + d / 2n) / d) / 1e17
function probability(x) {
  const raw = String(x).trim()
  ensure(
    /^(?:(?:0|1)?\.\d{1,12}|[01]|\d{1,12}\/\d{1,12})$/.test(raw),
    'Use probabilities from 0 to 1, as decimals or fractions with up to 12 digits',
  )
  let q
  if (raw.includes('/')) {
    const [a, b] = raw.split('/').map(BigInt)
    q = fraction(a, b)
  } else {
    const [a, b = ''] = raw.split('.')
    q = fraction(BigInt(a + b), 10n ** BigInt(b.length))
  }
  ensure(cmp(q, one) <= 0, 'A probability cannot exceed one')
  return q
}
function subsets(n, k, first = 0) {
  if (!k) return [[]]
  const sets = []
  for (let i = first; i <= n - k; i++)
    for (const suffix of subsets(n, k - 1, i + 1)) sets.push([i, ...suffix])
  return sets
}
function solve(rows) {
  // Gaussian elimination on a square augmented system over rational numbers.
  for (let i = 0; i < rows.length; i++) {
    let k = i
    while (k < rows.length && rows[k][i][0] === 0n) k++
    if (k === rows.length) return null
    ;[rows[i], rows[k]] = [rows[k], rows[i]]
    const pivot = rows[i][i]
    rows[i] = rows[i].map((z) => divide(z, pivot))
    for (let r = 0; r < rows.length; r++) {
      if (r === i) continue
      const scale = rows[r][i]
      if (scale[0]) rows[r] = rows[r].map((x, j) => sub(x, mul(scale, rows[i][j])))
    }
  }
  return rows.map((row) => row.at(-1))
}
const columns = (matrix) => matrix[0].map((_, k) => matrix.map((row) => row[k]))
const valueAgainst = (weights, envs) =>
  envs.map((col) => col.reduce((v, x, i) => add(v, mul(x, weights[i])), zero))

function vertices(matrix) {
  // If k policies have positive mass at a vertex, k independent tight
  // environment constraints and the sum equation pin their weights and value.
  const m = matrix.length,
    n = matrix[0].length,
    envs = columns(matrix)
  let best
  for (let k = 1; k <= Math.min(m, n); k++) {
    const bind = subsets(n, k)
    for (const rows of subsets(m, k))
      for (const tight of bind) {
        const solution = solve([
          [...rows.map(() => one), zero, one],
          ...tight.map((j) => [...rows.map((i) => matrix[i][j]), fraction(-1n), zero]),
        ])
        if (!solution || solution.some((q) => q[0] < 0n)) continue
        const value = solution.pop()
        if (best && cmp(best.value, value) >= 0) continue
        const weights = matrix.map(() => zero)
        rows.forEach((i, j) => (weights[i] = solution[j]))
        const payoffs = valueAgainst(weights, envs)
        if (payoffs.every((x) => cmp(x, value) >= 0)) best = { value, weights, payoffs }
      }
  }
  ensure(best, 'Unable to find a feasible distribution')
  return best
}

export function maximin(matrix, target = '4/5') {
  ensure(Array.isArray(matrix) && matrix.length >= 1 && matrix.length <= 5, 'Enter 1–5 policies')
  ensure(
    matrix.every(
      (row) => Array.isArray(row) && row.length === matrix[0].length && row.length >= 1 && row.length <= 5,
    ),
    'Enter 1–5 environments in each row',
  )
  const goal = probability(target)
  ensure(goal[0] > 0n, 'Choose a target above zero')
  const rates = matrix.map((row) => row.map(probability))
  const lower = vertices(rates)
  // Reversing the game gives an independently computed upper certificate.
  const upper = vertices(columns(rates).map((row) => row.map((x) => sub(one, x))))
  ensure(cmp(add(lower.value, upper.value), one) === 0, 'Maximin certificates disagree')
  const policyBound = upper.payoffs.map((x) => sub(one, x))
  return {
    exact: exact(lower.value),
    success: number(lower.value),
    feasible: cmp(lower.value, goal) >= 0,
    policyMix: lower.weights.map(exact),
    perEnvironment: lower.payoffs.map(exact),
    environmentMix: upper.weights.map(exact),
    perPolicy: policyBound.map(exact),
  }
}

export function feasibleMenu({ choices, work, reviews, target }) {
  ensure(Array.isArray(choices) && choices.length > 0 && choices.length <= 5, 'List 1–5 policies')
  const valid = (x) => Number.isSafeInteger(x) && x >= 0
  ensure(
    valid(work) && valid(reviews) && choices.every((x) => valid(x.work) && valid(x.reviews)),
    'Use nonnegative whole units for work and reviews',
  )
  const size = choices[0].rates?.length
  ensure(
    size > 0 && size <= 5 && choices.every((x) => Array.isArray(x.rates) && x.rates.length === size),
    'Give each policy a rate for each of 1–5 environments',
  )
  for (const x of choices) x.rates.forEach(probability)
  ensure(probability(target)[0] > 0n, 'Choose a target above zero')
  const allowed = choices.filter((x) => x.reviews <= reviews)
  const thresholds = [...new Set(allowed.map((x) => x.work))].sort((a, b) => a - b)
  const frontier = thresholds.map((cost) => {
    const indices = choices.flatMap((x, i) => (x.work <= cost && x.reviews <= reviews ? [i] : []))
    return {
      work: cost,
      indices,
      ...maximin(
        indices.map((i) => choices[i].rates),
        target,
      ),
    }
  })
  return {
    frontier,
    atBudget: frontier.filter((x) => x.work <= work).at(-1) ?? null,
    demand: frontier.find((x) => x.feasible)?.work ?? null,
  }
}
