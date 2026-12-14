/** Text-only Git handoff. A missing path is never an instruction to remove
 * a file. The patch uses a full-file hunk against the selected baseline. */
import { canonical, ensure, exact, key, id } from '../lib/records.mjs'
import { checkFiles, validatePath } from './context.mjs'

export async function digest(files) {
  checkFiles(files)
  ensure(
    globalThis.crypto?.subtle,
    'File integrity checks require a secure context. Open the loopback server.',
  )
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(files)))
  return 'sha256:' + Array.from(new Uint8Array(buf), (v) => v.toString(16).padStart(2, '0')).join('')
}

export async function importFiles(entries) {
  ensure(entries.length > 0 && entries.length <= 20, 'Select 1–20 text files')
  ensure(
    entries.reduce((n, r) => n + r.file.size, 0) <= 100000,
    'Keep the selected files under 100 KB in total.',
  )
  const files = {}
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
  for (const { path, file } of entries) {
    validatePath(path)
    ensure(!Object.hasOwn(files, path), 'Duplicate file path', [path])
    files[path] = decoder.decode(await file.arrayBuffer())
  }
  const snapshot = await digest(files)
  return { text: canonical({ format: 'source/1', files }), snapshot }
}

function hunk(text, sign) {
  const lines = text.split('\n')
  const newline = lines.at(-1) === ''
  if (newline) lines.pop()
  const body =
    lines.map((line) => sign + line + '\n').join('') + (newline ? '' : '\\ No newline at end of file\n')
  return { range: sign + (lines.length ? '1,' + lines.length : '0,0'), body, lines: lines.length }
}

export function changes(before, after) {
  checkFiles(before)
  checkFiles(after)
  const entries = [],
    omitted = Object.keys(before)
      .filter((path) => !Object.hasOwn(after, path))
      .sort()
  const unchanged = []
  for (const path of Object.keys(after).sort()) {
    if (before[path] === after[path]) {
      unchanged.push(path)
      continue
    }
    const added = !Object.hasOwn(before, path)
    const old = hunk(before[path] ?? '', '-'),
      next = hunk(after[path], '+')
    let diff = 'diff --git a/' + path + ' b/' + path + '\n'
    if (added) diff += 'new file mode 100644\n'
    if (old.lines || next.lines)
      diff +=
        '--- ' +
        (added ? '/dev/null' : 'a/' + path) +
        '\n+++ b/' +
        path +
        '\n@@ ' +
        old.range +
        ' ' +
        next.range +
        ' @@\n' +
        old.body +
        next.body
    entries.push({ path, added, diff })
  }
  return { entries, omitted, unchanged, patch: entries.map((x) => x.diff).join('') }
}

// Git ignores this preamble. Constrain every field to a record ID, a known
// label or a digest so content from an import cannot inject extra hunks.
export function patchDownload({ patch, base, candidate, uri, imported, bet, verdict, valid }) {
  ensure(patch, 'Select a different baseline')
  const from = base ? key(exact(base)) : 'empty',
    to = key(exact(candidate))
  const kind = imported ? 'import' : 'baseline'
  const git = typeof uri === 'string' && /^git:(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(uri) ? uri : null
  const header = [
    '# Realizing Intent · ' + id(bet),
    '# Base · ' + kind + ' · ' + from,
    ...(git ? ['# Commit · ' + git] : []),
    '# Candidate · ' + to + ' · ' + id(verdict) + ' · ' + (valid ? 'applicable' : 'unverified or stale'),
    '# Text additions and replacements only. No deletions or mode changes.',
  ].join('\n')
  const slug = (s) => s.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 34)
  const name =
    [slug(bet), kind, slug(from), ...(git ? [git.slice(4, 16)] : []), 'to', slug(to), verdict].join('-') +
    '.patch'
  return { name, body: header + '\n\n' + patch }
}
