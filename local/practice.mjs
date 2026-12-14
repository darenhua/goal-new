import { existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { subprocess } from '../agents/provider.mjs'
import { ensure, fields } from '../lib/records.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const grader = process.env.VEIL_DIR || join(root, 'vendor', 'veil')
export const available = existsSync(join(grader, 'veil', 'reviewer.py'))
export function exercise(value) {
  fields(value, ['index', 'resource', 'seed'], 'Practice task')
  ensure(
    Number.isSafeInteger(value.index) &&
      value.index >= 0 &&
      value.index < 50 &&
      value.seed === 42 &&
      typeof value.resource === 'string' &&
      /^[a-z]+$/.test(value.resource),
    'Unknown HTTP exercise',
  )
  return value
}
export async function review(ex, files) {
  ensure(available, 'Restore the bundled veil grader or set VEIL_DIR for HTTP practice')
  exercise(ex)
  const source = files['service.py']
  ensure(
    typeof source === 'string' && Object.keys(files).length === 1 && Buffer.byteLength(source) <= 24000,
    'The grader requires one service.py of up to 24 KB',
  )
  const result = await subprocess(
    'python3',
    ['-B', join(root, 'eval', 'practice.py')],
    JSON.stringify({ exercise: ex, source }),
    { timeout: 9500, env: { PATH: process.env.PATH, LANG: 'C.UTF-8', VEIL_DIR: grader } },
  )
  ensure(!result.code, 'The local HTTP grader needs the matching veil checkout and Bubblewrap')
  const output = JSON.parse(result.stdout)
  ensure(
    output.sourceHash === createHash('sha256').update(source).digest('hex'),
    'HTTP review snapshot mismatch',
  )
  return output
}
