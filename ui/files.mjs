import { sourceFiles } from '../agents/context.mjs'
import { changes, digest, importFiles, patchDownload } from '../agents/changes.mjs'
import { ensure, get, key, once, outcome, same, settled } from '../lib/records.mjs'
import { $, e, select, group, field, note, pre, action, badge, save, fileName } from './common.mjs'

export const fileFields = () =>
  group(
    'Import starting work · optional',
    '<label class="field"><span>Source files</span><input name="local-files" type="file" multiple></label>' +
      '<small>Choose up to 20 UTF-8 files, 100 KB combined. You can edit their relative paths below. The project keeps a local copy. Keep credentials out of the project. You choose what to share with agents at dispatch.</small>' +
      '<div id="path-fields" class="stack"></div>' +
      '<div id="plain-baseline">' +
      field('baseline', 'Or paste baseline text', '', {
        area: 4,
        required: false,
        hint: 'Imported work starts without an acceptance.',
      }) +
      '</div>',
  )

export function chooseFiles(dispatch = false) {
  const picker = dispatch ? $('#picked-files') : $('#panel [name=local-files]')
  if (!picker) return
  picker.onchange = () => {
    const entries = Array.from(picker.files)
    if (!dispatch) {
      const text = $('#plain-baseline')
      text.hidden = !!entries.length
      $('textarea', text).disabled = !!entries.length
    }
    const valid = entries.length <= 20 && entries.reduce((n, f) => n + f.size, 0) <= 100000
    $('#path-fields').innerHTML = valid
      ? entries
          .map((file, index) =>
            field('path-' + index, file.name + ' · ' + file.size + ' bytes', file.name, {
              attr: 'maxlength="180"',
            }),
          )
          .join('')
      : note('Choose up to 20 files, 100 KB combined.', 'warn')
    picker.setCustomValidity(valid ? '' : 'Too many files or too much source.')
  }
}
export async function additionalFiles(fd, files) {
  const picked = fd.getAll('local-files').filter((f) => f.name)
  if (!picked.length) return files
  const addition = sourceFiles(await startingPoint(fd))
  for (const path of Object.keys(addition))
    ensure(!Object.hasOwn(files, path), 'Remove the existing ' + path + ' first')
  return { ...files, ...addition }
}
export async function startingPoint(fd) {
  const local = fd.getAll('local-files').filter((f) => f.name)
  if (local.length)
    return importFiles(local.map((file, index) => ({ file, path: fd.get('path-' + index).trim() })))
  return fd.get('baseline')?.trim() ? { text: fd.get('baseline') } : null
}

async function verified(content) {
  const files = sourceFiles(content)
  ensure(Object.keys(files).length, 'No valid source files for this revision')
  const fingerprint = await digest(files)
  ensure(
    !content.snapshot || content.snapshot === fingerprint,
    'The file snapshot does not match the recorded source',
  )
  return files
}

export const transfer = {
  canDownload(record) {
    return record && Object.keys(sourceFiles(record.content)).length
      ? action('patch', 'Review files & patch', record.producer.id, 'outline-btn', 'downfile')
      : ''
  },
  async patchView(id) {
    const s = this.s,
      project = this.doc.id
    const b = once(s, id, 'bet')
    ensure(b.problem.id === this.p, 'Open the Results Sheet for this Problem')
    const output = outcome(s, id).candidate
    const candidate = get(s, output)
    const files = await verified(candidate.content)
    const original = this.timeline.versions.find((v) => v.kind === 'import')?.after
    const bases = original && !same(original, b.baseline) ? [original, b.baseline] : [b.baseline]
    const comparison = []
    for (const r of bases) {
      const record = r && get(s, r)
      const source =
        record && Object.keys(sourceFiles(record.content)).length ? await verified(record.content) : null
      comparison.push({
        r,
        record,
        source,
        imported: !!original && same(original, r),
        ...changes(source ?? {}, files),
      })
    }
    if (this.s !== s || project !== this.doc.id) return
    const valid = this.valid.evaluate(output)
    const verdict = settled(s, id)?.disposition ?? 'Pending a decision'
    const mood = valid.ok ? 'good' : 'warn'
    const label =
      badge(verdict, mood) +
      ' ' +
      badge(key(output)) +
      ' ' +
      badge(valid.ok ? 'Applicable' : 'Unverified or stale', mood)
    this.modal(
      'Review files & patch',
      '<div class="actions">' +
        label +
        '</div>' +
        '<small class="wrap">Source · ' +
        e(candidate.content.snapshot ?? 'No stored fingerprint') +
        '</small>' +
        select(
          'base',
          'Compare against',
          comparison.map(({ r, imported }, i) => [
            i,
            (imported ? 'Imported work' : 'Bet baseline') + ' · ' + (r ? key(r) : 'empty'),
          ]),
        ) +
        '<div id="patch-preview" class="stack"></div>' +
        '<small>Saving a patch leaves your project and repository untouched. Inspect the changes before applying them. From the matching checkout, check with <code>git apply --check &lt;file.patch&gt;</code>. Only text contents are captured.</small>',
      null,
      '',
      'wide',
    )
    const set = $('#panel [name=base]')
    const update = () => {
      const data = comparison[+set.value]
      this.fileTransfer = {
        files,
        bet: id,
        base: data.r,
        candidate: output,
        verdict: settled(s, id)?.disposition ?? 'pending',
        valid: valid.ok,
        uri: data.record?.content.uri,
        ...data,
      }
      $('#patch-preview').innerHTML =
        (data.record?.content.uri ? '<small class="wrap">' + e(data.record.content.uri) + '</small>' : '') +
        (data.imported && data.source
          ? note(
              'Cumulative changes from the imported files. Use a checkout containing those exact starting files.',
              'blue',
            )
          : '') +
        (!data.imported && data.source
          ? note(
              'This incremental patch requires ' +
                e(key(data.r)) +
                ' in your checkout, including earlier changes. A successful Git check cannot establish that all earlier changes are present.',
              'warn',
            )
          : '') +
        (!data.source ? note('This baseline has no source bundle. All files are additions.', 'blue') : '') +
        (data.omitted.length
          ? note(
              'Absent from the candidate and left untouched by this patch · ' + e(data.omitted.join(', ')),
              'warn',
            )
          : '') +
        data.entries
          .map((r) =>
            group((r.added ? 'New · ' : 'Changed · ') + r.path, pre(r.diff), data.entries.length === 1),
          )
          .join('') +
        (data.unchanged.length ? '<small>Unchanged · ' + e(data.unchanged.join(', ')) + '</small>' : '') +
        (data.entries.length
          ? action('patch-save', 'Save Git patch', '', 'primary', 'downfile')
          : note('No additions or text changes.')) +
        group(
          'Individual files',
          Object.keys(files)
            .sort()
            .map((path) => action('file-save', path, path, 'link', 'downfile'))
            .join(''),
        )
    }
    set.onchange = update
    update()
  },
  savePatch(path = null) {
    const x = this.fileTransfer
    if (path !== null) {
      ensure(Object.hasOwn(x.files, path), 'Unknown path')
      return save(fileName(path), x.files[path], 'text/plain')
    }
    const { name, body } = patchDownload(x)
    save(name, body, 'text/plain')
  },
}
