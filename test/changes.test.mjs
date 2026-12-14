import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { importFiles, digest, changes, patchDownload } from '../agents/changes.mjs'
import { hash } from '../agents/run.mjs'
import { checkFiles } from '../agents/context.mjs'

test('web import and controller agree on fingerprints, including byte-order marks and final newlines', async () => {
  const files = { 'src/name.mjs': '\ufeffexport const name="茶"\r\n', 'src/empty.mjs': '' }
  const rows = Object.entries(files).map(([path, src]) => ({ path, file: new File([src], path) }))
  const content = await importFiles(rows)
  assert.deepEqual(JSON.parse(content.text), { files, format: 'source/1' })
  assert.equal(content.snapshot, hash(files))
  await assert.rejects(importFiles([...rows, rows[0]]), /Duplicate/)
  await assert.rejects(importFiles([{ path: '../other', file: new File([''], 'other') }]))
  await assert.rejects(importFiles([{ path: 'binary', file: new File([new Uint8Array([0xff])], 'bad') }]))
  assert.throws(() => checkFiles({ folder: 'abc', 'folder/name.mjs': 'abc' }))
  assert.throws(() => changes({}, { 'x\n+++ changed': 'unsafe' }))
  await assert.rejects(digest({ 'bad.mjs': '\0' }))
})

test('Git applies complete text changes and additions while leaving omitted paths untouched', () => {
  const dir = mkdtempSync(join(tmpdir(), 'intent-patch-'))
  const git = (...args) => execFileSync('git', ['-C', dir, ...args], { stdio: 'pipe' })
  try {
    git('init', '-q')
    const before = { a: 'x\ny\n', b: 'before', blank: '', crlf: 'two\r\n', noname: '0\n', gone: 'secret' }
    const after = {
      a: 'z\n',
      b: 'after',
      blank: 'a',
      crlf: 'three\r\n',
      noname: '',
      'folder/file.mjs': 'export const coffee="☕"\n',
      new: '',
      same: 'line\n',
    }
    before.same = after.same
    for (const [path, source] of Object.entries(before)) writeFileSync(join(dir, path), source)
    git('add', '.')
    const { entries, patch, unchanged, omitted } = changes(before, after)
    assert.deepEqual(omitted, ['gone'])
    assert.ok(!patch.includes('secret'))
    assert.deepEqual(unchanged, ['same'])
    assert.equal(entries.length, 7)
    const args = {
      patch,
      base: { id: 'source', rev: 1 },
      candidate: { id: 'source', rev: 4 },
      uri: 'git:' + 'a'.repeat(40),
      imported: true,
      bet: 'b-2',
      verdict: 'accept',
      valid: true,
    }
    const download = patchDownload(args)
    assert.match(download.name, /import-source-1-aaaaaaaaaaaa-to-source-4-accept.patch/)
    assert.match(download.body, /git:aaaaaaaaaa/)
    assert.doesNotMatch(
      patchDownload({ ...args, uri: args.uri + '\ndiff --git a/private b/private' }).body,
      /private/,
    )
    writeFileSync(join(dir, 'changes.patch'), download.body)
    git('apply', '--check', 'changes.patch')
    git('apply', 'changes.patch')
    for (const [path, source] of Object.entries({ ...before, ...after }))
      assert.equal(readFileSync(join(dir, path), 'utf8'), source)
    assert.equal(changes(after, after).patch, '')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
