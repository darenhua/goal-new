/** User-selected Git blobs are copied once. Repositories are never modified. */
import { execFileSync } from 'node:child_process'
import { join, resolve, dirname, basename } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import {
  canonical,
  ensure,
  fields,
  list,
  string,
  unique,
  get,
  outcome,
  once,
  binding,
} from '../lib/records.mjs'
import { hash } from '../agents/run.mjs'
import { sourceFiles, validatePath, checkFiles } from '../agents/context.mjs'

export function fromGit(directory, recipe) {
  fields(recipe, ['title', 'objective', 'criteria', 'hypothesis', 'paths'], 'Project recipe')
  const paths = unique(list(recipe.paths).map(validatePath))
  ensure(paths.length >= 1 && paths.length <= 20, 'Select one to twenty tracked source files.')
  const repo = resolve(directory)
  const git = (...args) =>
    execFileSync('git', ['--no-optional-locks', '--literal-pathspecs', '-C', repo, ...args], {
      timeout: 10000,
      maxBuffer: 125000,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1' },
    })
  const rev = git('rev-parse', '--verify', 'HEAD^{commit}').toString().trim()
  ensure(/^[0-9a-f]{40,64}$/.test(rev), 'Cannot resolve a Git commit')
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
  const files = {}
  for (const path of paths) {
    const info = git('ls-tree', '-z', rev, '--', path).toString()
    const match = info.match(/^100(?:644|755) blob ([a-f0-9]+)\t([^\0]+)\0$/)
    ensure(match && match[2] === path, 'Pick a regular file tracked in HEAD. Supply the repository root.', [
      path,
    ])
    ensure(Number(git('cat-file', '-s', match[1])) <= 100000, 'Select a file under 100 KB', [path])
    files[path] = text.decode(git('cat-file', 'blob', match[1]))
  }
  checkFiles(files)
  const snapshot = hash(files)
  const title = string(recipe.title ?? basename(repo))
  const init = {
    op: 'init',
    id: 'root',
    title,
    objective: string(recipe.objective, 'Objective'),
    criteria: list(recipe.criteria, 'Criteria').map((text, i) => ({
      id: 'requirement-' + (i + 1),
      text: string(text),
    })),
    idea: { id: 'approach', hypothesis: string(recipe.hypothesis, 'Idea') },
    baseline: { uri: 'git:' + rev, text: canonical({ format: 'source/1', files }), snapshot },
  }
  return {
    format: 'rse-trace/0.8',
    name: title,
    description: 'Selected files from Git commit ' + rev,
    commands: [{ commandId: 'import-head', command: init }],
  }
}
export function sourceOf(state, problem, bet) {
  binding(state, problem)
  if (bet) ensure(once(state, bet, 'bet').problem.id === problem, 'Select a Bet of this Problem')
  const r = bet ? outcome(state, bet)?.candidate : state.heads[problem]
  ensure(r, 'No candidate at that reference')
  const content = get(state, r).content
  const files = sourceFiles(content)
  ensure(Object.keys(files).length, 'The output does not contain a source bundle')
  if (content.snapshot?.startsWith('sha256:'))
    ensure(content.snapshot === hash(files), 'Source digest differs from the recorded candidate')
  return files
}
export function extract(files, folder) {
  checkFiles(files)
  const dir = resolve(folder)
  mkdirSync(dir, { mode: 0o700 })
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true, mode: 0o700 })
    writeFileSync(join(dir, path), text, { flag: 'wx', mode: 0o600 })
  }
  return { dir, files: Object.keys(files), snapshot: hash(files) }
}
