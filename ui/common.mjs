import { key, current, all, get, ref } from '../lib/records.mjs'

export const $ = (css, el = document) => el.querySelector(css)
export const $$ = (css, el = document) => Array.from(el.querySelectorAll(css))
export const e = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
  )
export const uid = (prefix = 'id') =>
  prefix +
  '-' +
  Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(16).padStart(2, '0')).join('')
export const title = (s, p) => current(s, p).title
export const short = (s, n = 100) => (String(s ?? '').length > n ? String(s).slice(0, n - 2) + '…' : s)
export const lines = (v) =>
  String(v ?? '')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
export const fmt = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })
export const textOf = (c) => c?.text ?? c?.snapshot ?? 'Empty output'
export const fileName = (name) => name.replace(/[^a-z0-9._-]+/gi, '-').slice(0, 80) || 'project'
export function save(name, data, type = 'application/json') {
  const blob = new Blob([typeof data === 'string' ? data : JSON.stringify(data, null, 2)], { type })
  const url = URL.createObjectURL(blob),
    a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
export function icon(name, size = 17) {
  const paths = {
    tree: 'M4 4v11q0 3 3 3h6M4 7h9 M14 4h6v6h-6zM14 15h6v6h-6z',
    arrow: 'M4 12h15m-6-6 6 6-6 6',
    side: 'm9 5 7 7-7 7',
    back: 'm15 5-7 7 7 7',
    down: 'm5 9 7 7 7-7',
    plus: 'M12 4v16M4 12h16',
    x: 'M5 5l14 14M19 5 5 19',
    edit: 'M13 6l5 5M4 20l5-1L21 7l-4-4L5 15z',
    folder: 'M3 19h18V7h-9L9 4H3zM3 10h18',
    space: 'M3 3h7v6H3zM14 15h7v6h-7zM3 15h7v6H3zM6 9v6m0-3h11v3',
    time: 'M3 10a9 9 0 1 1 1 7M3 4v6h6m3-3v5l4 2',
    result: 'M5 3h14v18H5zM8 8h8m-8 4h8m-8 4h4',
    note: 'M3 4h18v13H9l-5 4v-4H3zM7 9h10m-10 4h5',
    agent: 'M3 5h18v14H3zM7 9l3 3-3 3m6 0h4',
    proof: 'M7 3h10M9 3v6L4 18q-1 3 2 3h12q3 0 2-3l-5-9V3M7 14h10',
    check: 'm4 12 5 5L20 6',
    warn: 'M12 3 2 21h20zM12 9v5m0 3v.2',
    menu: 'M4 6h16M4 12h16M4 18h16',
    downfile: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
    upload: 'M12 16V4M7 9l5-5 5 5M4 16v5h16v-5',
    layers: 'M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4',
    play: 'M6 4v16l14-8z',
    book: 'M12 6Q8 3 3 4v15q6-1 9 2 3-3 9-2V4q-5-1-9 2v15',
    link: 'M10 14l4-4m-7 1-2 2a4 4 0 0 0 6 6l3-3m-4-8 3-3a4 4 0 0 1 6 6l-2 2',
    eye: 'M2 12q10-15 20 0-10 15-20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    code: 'm8 6-6 6 6 6m8-12 6 6-6 6m-3-14-2 16',
    compare: 'M3 7h16l-4-4m6 14H5l4 4',
    more: 'M5 12h.5m6.5 0h.5m6.5 0h.5',
    target: 'M20 12a8 8 0 1 1-8-8M16 12a4 4 0 1 1-4-4m0 4 8-8m-4 0h4v4',
    dot: 'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
    help: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.1',
    save: 'M4 5h13l3 3v12H4zM8 5v5h7V5M8 20v-6h8v6',
    reset: 'M4 11a8 8 0 1 1 2 7M4 5v6h6',
    flag: 'M5 21V4c5-5 10 5 15 0v10c-5 5-10-5-15 0',
  }
  return (
    '<svg class="icon" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
    (name === 'more' ? 4 : 1.7) +
    '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    (paths[name] || paths.dot) +
    '"/></svg>'
  )
}
export const logo =
  '<svg width="29" height="29" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M4 26V9a4 4 0 0 1 4-4h17M4 24l10-10h13M15 14v13" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="26" cy="5" r="3.4" fill="#edb974"/><circle cx="26" cy="14" r="3.4" fill="currentColor"/><circle cx="15" cy="26" r="3.4" fill="currentColor"/></svg>'
export function action(act, label, value = '', style = '', symbol = '', extra = '') {
  return (
    '<button type="button" class="btn ' +
    style +
    '" data-act="' +
    e(act) +
    '" data-value="' +
    e(value) +
    '" ' +
    extra +
    '>' +
    (symbol ? icon(symbol) : '') +
    e(label) +
    '</button>'
  )
}
export function iconBtn(act, label, value = '', symbol = 'plus', style = '') {
  return action(
    act,
    '',
    value,
    'icon-btn ' + style,
    symbol,
    'title="' + e(label) + '" aria-label="' + e(label) + '"',
  )
}
export const refBtn = (r, label) =>
  r ? action('inspect', label ?? key(r), key(r), 'ref') : '<span class="muted">Empty</span>'
export const badge = (label, style = '') => '<span class="badge ' + style + '">' + e(label) + '</span>'
export const tone = (d) =>
  ({
    accept: 'good',
    accepted: 'good',
    applicable: 'good',
    pass: 'good',
    ready: 'good',
    reverify: 'blue',
    'complete-investigation': 'blue',
    fail: 'bad',
    reject: 'bad',
    stale: 'warn',
    unresolved: 'warn',
    uncertain: 'warn',
    partial: 'warn',
    question: 'warn',
    running: 'blue',
    checking: 'blue',
  })[d] || ''
export function stateBadge(status) {
  return badge(
    status
      ? status.ok
        ? 'Applicable'
        : status.reason === 'Imported baseline'
          ? 'Baseline'
          : 'Needs review'
      : 'No output',
    status?.ok ? 'good' : status ? 'warn' : '',
  )
}
export function label(s, r) {
  const x = get(s, r)
  return (
    x.title ||
    x.description ||
    x.text ||
    x.hypothesis ||
    x.expectation ||
    x.observation ||
    x.reason ||
    x.role ||
    x.disposition ||
    x.type
  )
}
export function options(opts, picked = '') {
  return opts
    .map((x) => {
      const [v, l] = Array.isArray(x) ? x : [x, x]
      return (
        '<option value="' +
        e(v) +
        '"' +
        (String(v) === String(picked) ? ' selected' : '') +
        '>' +
        e(l) +
        '</option>'
      )
    })
    .join('')
}
export function field(name, text, val = '', opts = {}) {
  const { area = 0, required = true, placeholder = '', hint = '', attr = '', type = 'text' } = opts
  const attrs =
    'name="' + e(name) + '" ' + (required ? 'required' : '') + ' placeholder="' + e(placeholder) + '" ' + attr
  return (
    '<label class="field"><span>' +
    e(text) +
    '</span>' +
    (area
      ? '<textarea ' + attrs + ' rows="' + area + '">' + e(val) + '</textarea>'
      : '<input type="' + type + '" ' + attrs + ' value="' + e(val) + '">') +
    (hint ? '<small>' + e(hint) + '</small>' : '') +
    '</label>'
  )
}
export const area = (n, l, v = '', r = 3, hint = '', required = true) =>
  field(n, l, v, { area: r, hint, required })
export const select = (n, l, opts, v = '', extra = '') =>
  '<label class="field"><span>' +
  e(l) +
  '</span><select name="' +
  e(n) +
  '" ' +
  extra +
  '>' +
  options(opts, v) +
  '</select></label>'
export const check = (n, l, v = 'yes', picked = false, attrs = '') =>
  '<label class="check"><input type="checkbox" name="' +
  e(n) +
  '" value="' +
  e(v) +
  '" ' +
  (picked ? 'checked' : '') +
  ' ' +
  attrs +
  '><span>' +
  e(l) +
  '</span></label>'
export const group = (label, body, open = false) =>
  '<details class="group" ' +
  (open ? 'open' : '') +
  '><summary>' +
  e(label) +
  '</summary><div class="stack">' +
  body +
  '</div></details>'
export const block = (heading, body, tools = '', cl = '') =>
  '<section class="card ' +
  cl +
  '"><div class="section-head"><h3>' +
  e(heading) +
  '</h3>' +
  tools +
  '</div>' +
  body +
  '</section>'
export const note = (body, style = '') => '<div class="note ' + style + '">' + body + '</div>'
export const pre = (x) => '<pre>' + e(typeof x === 'string' ? x : JSON.stringify(x, null, 2)) + '</pre>'
export const emptyBox = (msg, button = '') => '<div class="empty"><p>' + e(msg) + '</p>' + button + '</div>'
export const refList = (s, predicate = () => true) =>
  all(s)
    .filter(predicate)
    .reverse()
    .map((x) => [key(x), key(x) + ' · ' + short(label(s, ref(x)), 52)])
export const refField = (s, n, l, value, filter = () => true, optional = false) =>
  select(n, l, [...(optional ? [['', 'None']] : []), ...refList(s, filter)], value ? key(value) : '')
export const evidenceText = (x) => x.content?.text ?? x.content?.snapshot ?? x.description
export function previewContent(content) {
  if (!content) return '<p class="muted">No materialized output.</p>'
  const text = textOf(content)
  let body = pre(text)
  try {
    const bundle = JSON.parse(text)
    if (bundle.format === 'source/1')
      body = Object.entries(bundle.files)
        .map(([path, src]) => '<h4>' + e(path) + '</h4>' + pre(src))
        .join('')
  } catch {}
  if (content.snapshot && content.text) body += '<span class="meta wrap">' + e(content.snapshot) + '</span>'
  if (content.uri) body += '<p>' + e(content.uri) + '</p>'
  return body
}
