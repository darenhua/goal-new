'use strict'
const $ = (s) => document.querySelector(s)
const main = $('#main'),
  modal = $('#modal')
const names = {
  'claude-code': 'Claude Code',
  convention: 'Convention',
  sampled: 'Sampled',
  synthetic: 'Synthetic',
  'best-of-3': 'Best of 3',
}
const exits = {
  confirmed: 'Confirmed',
  reviews: 'Review cap',
  credits: 'Credit cap',
  crash: 'Crash',
  timeout: 'Timeout',
  stopped: 'Stopped',
}
const icons = {
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  play: 'M6 4l13 8-13 8z',
  check: 'm5 12 5 5L20 6',
  hide: 'M3 12c5-9 13-9 18 0-5 9-13 9-18 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  db: 'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0m0 0v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0',
  code: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  table: 'M3 4h18v16H3zM3 10h18M9 10v10',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v6l4 2',
  list: 'M8 5h13M8 12h13M8 19h13M3 5h.3M3 12h.3M3 19h.3',
  layers: 'm12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
}
const icon = (k) =>
  '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' +
  icons[k] +
  '"/></svg>'
const esc = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const pct = (x) => (x == null ? '—' : +(100 * x).toFixed(1) + '%')
const num = (x) => Number(x).toLocaleString('en-US', { maximumFractionDigits: 2 })
const signed = (x) => (x == null ? '—' : (x > 0 ? '+' : '') + num(x * 100) + ' pp')
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
const uniq = (xs) => [...new Set(xs)]
const date = (x) =>
  new Date(x).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
const btn = (text, cmd, cls = '') =>
  '<button class="' + cls + '" data-do="' + esc(cmd) + '">' + text + '</button>'
const status = (r) =>
  '<span class="status ' +
  (r.success ? 'yes' : 'no') +
  '">' +
  icon(r.success ? 'check' : 'close') +
  esc(exits[r.exit]) +
  '</span>'
const key = 'veil.workspace.v2'
let data,
  batch,
  rows,
  selected,
  focus,
  agent,
  mask = false,
  tab = 'code',
  filter = 'all',
  unit = 'credits',
  group = 'all',
  sort = 'default',
  guess = false,
  compare = ''
const task = (r) => data.tasks[r.task]
const get = (id) => data.runs.find((r) => r.id === id)
const current = () => get(selected) || rows[0]
const url = (route = '', query = '') => '#/' + route + '?set=' + batch.id + query
const routeInfo = () => new URL(location.hash.slice(1) || '/', 'http://veil.local')
const agentLink = (k) => '<a class="link" href="' + url('a/' + k) + '">' + esc(names[k] || k) + '</a>'
const taskLink = (r) =>
  '<a class="link" href="' + url('t/' + task(r).id) + '">' + esc(task(r).name) + '</a>'
const replayLink = (r, i = null) =>
  '<a class="btn primary" href="' +
  url('r/' + r.id, i == null ? '' : '&step=' + i) +
  '">' +
  icon('play') +
  'Full replay</a>'
function saveFile(name, text, mime = 'application/json') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: mime }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
function cohortMenu() {
  return (
    '<label class="cohort">' +
    icon('layers') +
    '<select id="cohort" aria-label="Run set">' +
    data.batches
      .filter((b) => b.kind !== 'diagnostic' && Object.keys(b.scores).length)
      .map(
        (b) =>
          '<option value="' +
          b.id +
          '" ' +
          (b === batch ? 'selected' : '') +
          '>' +
          esc(b.name) +
          '</option>',
      )
      .join('') +
    '</select></label>'
  )
}
function heading(title, back = '', menu = true) {
  return (
    (back
      ? '<a class="crumb" href="' +
        url() +
        '">Results</a> <span class="sub">/ &nbsp; ' +
        esc(back) +
        '</span>'
      : '') +
    '<div class="head"><h1>' +
    esc(title) +
    '</h1>' +
    (menu ? cohortMenu() : '') +
    '</div>'
  )
}
function table(headers, body, cls = '') {
  return (
    '<div class="scroll"><table class="' +
    cls +
    '"><thead><tr>' +
    headers.map((s) => '<th>' + s + '</th>').join('') +
    '</tr></thead><tbody>' +
    body +
    '</tbody></table></div>'
  )
}
function stat(label, value, note = '') {
  return (
    '<div class="stat"><span>' +
    label +
    '</span><strong>' +
    value +
    '</strong><small>' +
    note +
    '</small></div>'
  )
}
function summary(ag, rs) {
  const s = batch.scores[ag],
    t = rs[0],
    live = t.meter === 'tokens'
  const points =
    batch.kind === 'calibration'
      ? uniq(rs.map((r) => r.protocol)).map((p) => {
          const a = rs.filter((r) => r.protocol === p)
          return [a[0], avg(a.map((r) => +r.success)), p]
        })
      : rs.length <= 12
        ? rs.map((r) => [r, live ? r.tokens : r.credits, task(r).resource])
        : uniq(rs.map((r) => r.task)).map((h) => {
            const a = rs.filter((r) => r.task === h)
            return [a[0], avg(a.map((r) => +r.success)), task(a[0]).resource]
          })
  const max = rs.length > 12 ? 1 : Math.max(...points.map((p) => p[1]), 0.001)
  const bars = points
    .map(([r, v, name]) => {
      const color = rs.length > 12 ? '' : r.success ? '' : 'miss'
      const val = rs.length > 12 ? pct(v) : num(v)
      return (
        '<button data-do="pick:' +
        r.id +
        '" aria-label="' +
        esc(name + ' ' + val) +
        '" title="' +
        esc(name + ' · ' + val) +
        '" class="bar ' +
        color +
        ' ' +
        (selected === r.id ? 'marked' : '') +
        '">' +
        (points.length <= 10 ? '<small>' + (live ? num(v / 1000) + 'k' : val) + '</small>' : '') +
        '<i style="height:' +
        Math.max(2, (v / max) * 85) +
        'px"></i>' +
        (points.length <= 10
          ? '<span class="barlabel">' +
            esc(name) +
            '</span><span class="abbr">' +
            esc(name.slice(0, 3)) +
            '</span>'
          : '') +
        '</button>'
      )
    })
    .join('')
  const calibration = batch.kind === 'calibration'
  return (
    '<section class="summary"><div class="total"><div class="caption">' +
    agentLink(ag) +
    ' <span>/</span> ' +
    (calibration ? 'All protocols' : 'Success rate') +
    '</div>' +
    '<div class="score">' +
    pct(s.rate) +
    '</div><p>' +
    s.wins +
    ' of ' +
    s.n +
    ' confirmed</p><small>' +
    (calibration ? 'Exhaustive enumeration' : '95% interval &nbsp; ' + s.ci.map(pct).join(' – ')) +
    '</small></div>' +
    '<div class="stats">' +
    stat('First pass', s.first + '<em> / ' + s.n + '</em>') +
    stat('Reviews', s.reviews) +
    stat('Credits', num(s.credits)) +
    stat(live ? 'Tokens' : 'Prediction', live ? num(s.tokens) : pct(s.predicted)) +
    '</div>' +
    '<div class="plot"><div class="apart"><span>' +
    (calibration
      ? 'Success by protocol'
      : rs.length > 12
        ? 'Success by task'
        : live
          ? 'Tokens by task'
          : 'Credits by task') +
    '</span>' +
    (rs.length <= 12 ? '<div class="legend"><span>Pass</span><span>Fail</span></div>' : '') +
    '</div><div class="bars">' +
    bars +
    '</div></div></section>' +
    '<div class="meta"><span>' +
    icon('db') +
    esc(batch.kind === 'browser' ? 'Browser run' : date(batch.created)) +
    '</span><span>' +
    esc(t.model) +
    '</span><span>' +
    t.caps.credits +
    ' credits / ' +
    t.caps.reviews +
    ' reviews per run</span><span>' +
    esc(
      uniq(Object.values(t.hints)).join(', ') === 'none'
        ? 'No hints'
        : uniq(Object.values(t.hints)).join(', ') + ' hints',
    ) +
    '</span><span>' +
    esc(calibration ? '3 protocols' : t.mode === 'paired' ? 'Ordered pairs first' : t.mode) +
    '</span></div>'
  )
}
function board(r, hidden) {
  const t = task(r),
    subs = r.submissions
  if (!subs.length) return '<p class="hint">No submissions recorded.</p>'
  return (
    '<div class="choicegrid" style="--n:' +
    subs.length +
    '"><div class="choicehead">Decision</div>' +
    subs.map((s) => '<div class="choicehead center">Rev ' + s.index + '</div>').join('') +
    t.choices
      .map(
        (c) =>
          '<div class="choice"><b>' +
          c.id +
          '</b>' +
          esc(c.label) +
          '</div>' +
          subs
            .map((s) => {
              const i = r.protocol.split('|').findIndex((g) => g.includes(c.id))
              const unknown =
                hidden && !s.reply.confirmed && (s.reply.group == null || i >= s.reply.group)
              const wrong = s.wrong.includes(c.id)
              const value = unknown ? 'Hidden' : wrong ? 'Wrong' : 'Right'
              const title = unknown
                ? 'Unrevealed'
                : hidden
                  ? value
                  : 'Built ' +
                    (c.values[s.built[c.id]] || 'neither') +
                    ' · target ' +
                    c.values[r.target[c.id]]
              return (
                '<button data-do="revision:' +
                r.id +
                ':' +
                s.step +
                '" class="cell ' +
                (unknown ? 'unknown' : wrong ? 'bad' : 'good') +
                '" title="' +
                esc(title) +
                '" aria-label="' +
                esc(c.label + ' revision ' + s.index + ' ' + title) +
                '">' +
                (unknown ? '?' : icon(wrong ? 'close' : 'check')) +
                value +
                '</button>'
              )
            })
            .join(''),
      )
      .join('') +
    '</div>'
  )
}
function timeline(r, active = -1) {
  const max = Math.max(r.credits, 1)
  return (
    '<div class="timeline" aria-label="Episode steps">' +
    r.steps
      .map(
        (s) =>
          '<button style="flex-grow:' +
          (((s.credits || 0) / max) * 90 + 1) +
          '" class="' +
          s.kind +
          ' ' +
          (active === s.index ? 'here' : '') +
          '" title="' +
          esc(s.index + 1 + ' · ' + s.text.slice(0, 90)) +
          '" aria-label="Step ' +
          (s.index + 1) +
          ' ' +
          s.kind +
          '" data-do="revision:' +
          r.id +
          ':' +
          s.index +
          '"></button>',
      )
      .join('') +
    '</div>'
  )
}
function switcher() {
  return (
    '<div class="switch">' +
    btn('Ground truth', 'mask:0', mask ? '' : 'on') +
    btn('Agent feedback', 'mask:1', mask ? 'on' : '') +
    '</div>'
  )
}
function panel(r, detail = false) {
  const t = task(r)
  return (
    '<div class="boxbody"><div class="apart"><span class="kicker">Run preview</span>' +
    status(r) +
    '</div><h2 class="title">' +
    taskLink(r) +
    '</h2>' +
    '<div class="sub">' +
    agentLink(r.agent) +
    ' &nbsp;·&nbsp; <code>' +
    esc(r.protocol) +
    '</code> &nbsp;·&nbsp; Seed ' +
    r.seed +
    '</div>' +
    '<p class="prompt">' +
    esc(r.prompt.split('\n\n')[0]) +
    '</p>' +
    (detail
      ? '<details><summary>Implementation contract</summary><pre>' +
        esc(r.instruction || r.prompt) +
        '</pre></details>'
      : '') +
    switcher() +
    board(r, mask) +
    (r.prediction
      ? '<div class="hint prediction">' +
        (r.prediction.basis ? 'Cross-task estimate' : 'Predicted success') +
        ' &nbsp; ' +
        pct(r.prediction.success) +
        '</div>'
      : '') +
    '<div class="apart thin"><span>' +
    r.steps.length +
    ' steps</span><span>' +
    r.submissions.length +
    '/' +
    r.caps.reviews +
    ' reviews &nbsp; · &nbsp; ' +
    num(r.credits) +
    '/' +
    r.caps.credits +
    ' credits</span></div>' +
    timeline(r) +
    '<div class="apart bottom">' +
    btn('Previous', 'prev:' + r.id, 'quiet') +
    btn('Next', 'next:' + r.id, 'quiet') +
    replayLink(r) +
    '</div></div>'
  )
}
function runList(rs, inline = false) {
  return table(
    ['Task', 'Outcome', 'Reviews', 'Credits', ''],
    rs
      .map(
        (r) =>
          '<tr class="' +
          (inline && r.id === selected ? 'picked' : '') +
          '" data-do="' +
          (inline ? 'pick:' : 'preview:') +
          r.id +
          '"><td>' +
          btn(esc(task(r).name), (inline ? 'pick:' : 'preview:') + r.id, 'rowname') +
          (inline ? '' : '<small>' + esc(names[r.agent]) + ' · ' + r.protocol + '</small>') +
          '</td><td>' +
          status(r) +
          '</td><td>' +
          r.submissions.length +
          '<span class="sub"> / ' +
          r.caps.reviews +
          '</span></td><td>' +
          num(r.credits) +
          '</td><td><a class="go" href="' +
          url('r/' + r.id) +
          '" aria-label="Replay ' +
          esc(task(r).name) +
          '">' +
          icon('play') +
          '</a></td></tr>',
      )
      .join(''),
    'runs',
  )
}
function makeList(rs) {
  const shown = rs.filter((r) => filter === 'all' || (filter === 'pass') === r.success)
  return (
    '<div class="box"><div class="boxhead"><h2>Task runs <span class="count">' +
    shown.length +
    '</span></h2><select id="filter" aria-label="Filter outcomes"><option value="all">All outcomes</option><option value="pass" ' +
    (filter === 'pass' ? 'selected' : '') +
    '>Confirmed</option><option value="fail" ' +
    (filter === 'fail' ? 'selected' : '') +
    '>Failed</option></select></div>' +
    (shown.length ? runList(shown, true) : '<p class="boxbody">No matching runs.</p>') +
    '</div>'
  )
}
function leaders() {
  const scores = Object.entries(batch.scores).sort((a, b) => b[1].rate - a[1].rate)
  return (
    '<section class="box block"><div class="boxhead"><h2>Leaderboard</h2><span class="sub">Success at fixed caps</span></div>' +
    table(
      ['Rank', 'Agent', 'Confirmed', 'Success', '95% interval', 'Mean credits', 'Gap'],
      scores
        .map(
          ([a, s], i) =>
            '<tr><td>' +
            (i + 1) +
            '</td><td>' +
            agentLink(a) +
            '</td><td>' +
            s.wins +
            ' / ' +
            s.n +
            '</td><td><b>' +
            pct(s.rate) +
            '</b></td><td>' +
            s.ci.map(pct).join(' – ') +
            '</td><td>' +
            num(s.credits / s.n) +
            '</td><td>' +
            signed(s.gap) +
            '</td></tr>',
        )
        .join(''),
    ) +
    '</section>'
  )
}
function matrix() {
  const keys = uniq(rows.map((r) => r.task))
  const agents = Object.keys(batch.scores)
  return (
    '<section class="box block"><div class="boxhead"><h2>Agent × task</h2><span class="sub">Success · mean reviews</span></div>' +
    table(
      ['Task', ...agents.map((a) => agentLink(a))],
      keys
        .map((h) => {
          const group = rows.filter((r) => r.task === h)
          return (
            '<tr><td>' +
            taskLink(group[0]) +
            '</td>' +
            agents
              .map((a) => {
                const runs = group.filter((r) => r.agent === a)
                if (!runs.length) return '<td>—</td>'
                const rate = avg(runs.map((r) => +r.success)),
                  reviews = avg(runs.map((r) => r.submissions.length))
                return (
                  '<td>' +
                  btn(
                    (runs.some((r) => r.exit === 'crash') ? '× ' : '') +
                      pct(rate) +
                      ' · ' +
                      num(reviews),
                    'preview:' + runs[0].id,
                    'matrix ' + (rate >= 0.5 ? 'good' : 'bad'),
                  ) +
                  '</td>'
                )
              })
              .join('') +
            '</tr>'
          )
        })
        .join(''),
    ) +
    '</section>'
  )
}
function gallery() {
  const best = uniq(rows.map((r) => r.task))
    .map((h) => rows.filter((r) => r.task === h && r.success).sort((a, b) => a.credits - b.credits)[0])
    .filter(Boolean)
  if (!best.length) return ''
  return (
    '<section class="block"><h2>Cheapest confirmed runs</h2><div class="gallery">' +
    best
      .map((r) =>
        btn(
          '<b>' +
            esc(task(r).name) +
            '</b><span>' +
            esc(names[r.agent]) +
            ' · ' +
            num(r.credits) +
            ' credits</span>',
          'preview:' + r.id,
          'tile',
        ),
      )
      .join('') +
    '</div></section>'
  )
}
function scatter(points, cal = false) {
  if (!points.length) return '<p class="hint">No calibrated cost model is available for this set.</p>'
  const max = cal ? 1 : Math.max(...points.map((p) => p.x), 1) * 1.1
  const ticks = [0, 0.25, 0.5, 0.75, 1]
  return (
    '<div class="scatter" role="group" aria-label="Success plot">' +
    ticks
      .map(
        (t) =>
          '<div class="tick" style="bottom:' +
          100 * t +
          '%"><span>' +
          pct(t) +
          '</span></div><span class="xtick" style="left:' +
          100 * t +
          '%">' +
          (cal ? pct(t) : num(max * t)) +
          '</span>',
      )
      .join('') +
    (cal
      ? '<svg viewBox="0 0 100 100" preserveAspectRatio="none" class="ideal" aria-label="Perfect calibration"><path d="M0 100L100 0" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-dasharray="6 6" fill="none"/></svg>'
      : '') +
    points
      .map(
        (p) =>
          '<button data-do="' +
          p.action +
          '" class="dot ' +
          (p.ring ? 'ring' : '') +
          '" style="left:' +
          (p.x / max) * 100 +
          '%;bottom:' +
          p.y * 100 +
          '%" aria-label="' +
          esc(p.label) +
          '" title="' +
          esc(p.label) +
          '">' +
          (!cal ? '<span>' + esc(p.label) + '</span>' : '') +
          '</button>',
      )
      .join('') +
    '</div><div class="axis">' +
    (cal ? 'Predicted success' : 'Mean ' + unit + ' per run') +
    '</div>'
  )
}
function costPlot() {
  const dots = Object.entries(batch.scores).map(([a, s]) => ({
    action: 'agent:' + a,
    label: names[a],
    x: s[unit] / s.n,
    y: s.rate,
  }))
  for (const d of dots) d.ring = !dots.some((q) => q.x <= d.x && q.y >= d.y && (q.x < d.x || q.y > d.y))
  return (
    '<section class="box block"><div class="boxhead"><h2>Success vs. cost</h2>' +
    (rows.some((r) => r.tokens)
      ? btn(unit === 'credits' ? 'Show tokens' : 'Show credits', 'unit')
      : '<span class="sub">Rings mark the efficiency frontier</span>') +
    '</div>' +
    scatter(dots) +
    '</section>'
  )
}
function matched() {
  const live = data.batches.filter((b) => b.kind === 'live' && b.scores['claude-code'])
  if (batch.kind !== 'live' || live.length < 2) return ''
  const same = live.filter((b) => {
    const sample = data.runs.filter((r) => r.batch === b.id)
    return (
      sample.length === rows.length &&
      rows.every((r) =>
        sample.some(
          (x) =>
            x.task === r.task &&
            x.model === r.model &&
            x.seed === r.seed &&
            x.protocol === r.protocol &&
            JSON.stringify(x.caps) === JSON.stringify(r.caps),
        ),
      )
    )
  })
  if (same.length < 2) return ''
  return (
    '<section class="box block"><div class="boxhead"><h2>Matched hint trials</h2><span class="sub">Same tasks, targets and caps</span></div>' +
    table(
      ['Run set', 'First pass', 'Confirmed', 'Success', 'Reviews', 'Tokens'],
      same
        .map((b) => {
          const s = b.scores['claude-code']
          return (
            '<tr><td><a class="link" href="#/?set=' +
            b.id +
            '">' +
            esc(b.name) +
            '</a></td><td>' +
            s.first +
            '/' +
            s.n +
            '</td><td>' +
            s.wins +
            '/' +
            s.n +
            '</td><td>' +
            pct(s.rate) +
            '</td><td>' +
            s.reviews +
            '</td><td>' +
            num(s.tokens) +
            '</td></tr>'
          )
        })
        .join(''),
    ) +
    '</section>'
  )
}
function results() {
  const multi = Object.keys(batch.scores).length > 1
  const rs = rows.filter((r) => r.agent === agent)
  const picked = current()
  return (
    heading('Benchmark results') +
    (multi
      ? '<div class="switch agents">' +
        Object.keys(batch.scores)
          .map((a) => btn(names[a], 'select:' + a, agent === a ? 'on' : ''))
          .join('') +
        '</div>'
      : '') +
    summary(agent, rs) +
    (multi ? leaders() : '') +
    '<div class="split"><div>' +
    makeList(rs) +
    '</div><aside class="box" id="preview">' +
    panel(picked) +
    '</aside></div>' +
    matched() +
    (multi ? costPlot() + matrix() : batch.kind === 'calibration' ? calibrationBody() : '') +
    gallery()
  )
}
function agentPage(id) {
  const s = batch.scores[id]
  if (!s) return results()
  const rs = rows.filter((r) => r.agent === id)
  const others = Object.keys(batch.scores).filter((a) => a !== id)
  return (
    heading(names[id], 'Agent', false) +
    summary(id, rs) +
    '<div class="box block"><div class="boxhead"><h2>Agent profile</h2>' +
    (others.length
      ? '<select id="compare" aria-label="Compare agent"><option value="">Compare with…</option>' +
        others
          .map(
            (a) =>
              '<option value="' +
              a +
              '" ' +
              (a === compare ? 'selected' : '') +
              '>' +
              names[a] +
              '</option>',
          )
          .join('') +
        '</select>'
      : '') +
    '</div>' +
    table(
      ['Agent', 'Success', 'Gap', 'Regressions', 'Crashes', 'Leak attempts'],
      [id, ...others.filter((a) => a === compare)]
        .map((a) => {
          const x = batch.scores[a]
          return (
            '<tr><td>' +
            names[a] +
            '</td><td>' +
            pct(x.rate) +
            '</td><td>' +
            signed(x.gap) +
            '</td><td>' +
            x.regressions +
            '</td><td>' +
            x.crashes +
            '</td><td>' +
            x.leaks +
            '</td></tr>'
          )
        })
        .join(''),
    ) +
    '</div><div class="box block"><div class="boxhead"><h2>All runs</h2></div>' +
    runList(rs) +
    '</div>'
  )
}
function taskPage(id) {
  const rs = rows.filter((r) => task(r).id === id)
  if (!rs.length) return results()
  if (sort === 'credits') rs.sort((a, b) => a.credits - b.credits)
  if (sort === 'success') rs.sort((a, b) => b.success - a.success)
  const r = rs[0],
    t = task(r)
  return (
    heading(t.name, 'Task', false) +
    '<div class="box boxbody"><div class="apart"><span class="kicker">' +
    t.ids.length +
    ' choices · ' +
    esc(uniq(rs.map((r) => r.protocol)).join(' / ')) +
    ' · ' +
    esc(uniq(Object.values(r.hints)).join(', ')) +
    ' hints</span>' +
    btn(guess ? 'Reveal choices' : 'Guess first', 'guess') +
    '</div><p class="prompt">' +
    esc(t.prompt) +
    '</p><details><summary>Service contract</summary><pre>' +
    esc(t.contract) +
    '</pre></details>' +
    (guess
      ? '<p>Which decisions do you think the prompt left open?</p><textarea aria-label="Your guess" placeholder="Write down your predictions before revealing"></textarea>'
      : table(
          ['Decision', 'Reading 1', 'Reading 2', 'Right on first try'],
          t.choices
            .map((c) => {
              const valid = rs.filter((x) => x.submissions.length)
              return (
                '<tr><td>' +
                c.id +
                ' · ' +
                esc(c.label) +
                '</td><td>' +
                esc(c.values[0]) +
                '</td><td>' +
                esc(c.values[1]) +
                '</td><td>' +
                (valid.length
                  ? pct(avg(valid.map((x) => +!x.submissions[0].wrong.includes(c.id))))
                  : '—') +
                '</td></tr>'
              )
            })
            .join(''),
        )) +
    '<div class="meta"><span>' +
    t.version +
    '</span><span>' +
    esc(t.hash.slice(0, 12)) +
    '</span><span>' +
    t.dag.nodes.length +
    ' nodes</span><span>Human audit ' +
    esc(data.checks[r.task]?.human || 'pending') +
    '</span></div></div>' +
    '<div class="box block"><div class="boxhead"><h2>Runs by agent</h2><select id="sort" aria-label="Sort by">' +
    ['default', 'success', 'credits']
      .map(
        (k) =>
          '<option value="' + k + '" ' + (k === sort ? 'selected' : '') + '>Sort · ' + k + '</option>',
      )
      .join('') +
    '</select></div>' +
    runList(rs) +
    '</div>'
  )
}
function replay(r, step) {
  const i = Math.min(
    Math.max(0, step == null ? r.steps.length - 1 : Number(step) || 0),
    r.steps.length - 1,
  )
  focus = i
  const t = task(r),
    s = r.steps[i],
    subs = r.submissions.filter((x) => x.step <= i),
    last = subs.at(-1)
  const content = last ? data.files[last.file] : r.prompt
  const patch = last?.diff || 'Select a second submission to see changes.'
  const source =
    tab === 'code'
      ? esc(content)
      : patch
          .split('\n')
          .map(
            (l) =>
              '<span class="' +
              (l.startsWith('+') ? 'added' : l.startsWith('-') ? 'removed' : '') +
              '">' +
              esc(l) +
              '</span>',
          )
          .join('\n')
  return (
    heading(t.name, 'Replay', false) +
    '<div class="box boxbody"><div class="apart"><div class="flex">' +
    status(r) +
    agentLink(r.agent) +
    '<code>' +
    esc(r.protocol) +
    '</code></div><span class="sub">' +
    r.id +
    ' · ' +
    num(r.credits) +
    ' credits · ' +
    num(r.tokens) +
    ' tokens</span></div>' +
    timeline(r, i) +
    '<div class="apart"><div class="flex">' +
    btn('Previous step', 'step:' + Math.max(0, i - 1), 'quiet') +
    btn('Next step', 'step:' + Math.min(r.steps.length - 1, i + 1), 'quiet') +
    '</div><span>Step ' +
    (i + 1) +
    ' of ' +
    r.steps.length +
    '</span></div></div>' +
    '<div class="split replay"><div><div class="box"><div class="boxhead"><h2>Transcript</h2>' +
    btn('Preview', 'preview:' + r.id, 'quiet') +
    '</div>' +
    r.steps
      .map(
        (x, j) =>
          '<button class="step ' +
          (i === j ? 'active' : '') +
          '" data-do="step:' +
          j +
          '"><span>' +
          String(j + 1).padStart(2, '0') +
          '</span><span><b>' +
          esc(x.kind) +
          '</b> ' +
          (x.credits ? '<small>' + num(x.credits) + ' cr</small>' : '') +
          '<span class="detail">' +
          esc(x.kind === 'prompt' ? 'Task prompt and contract' : x.text) +
          '</span>' +
          (x.tokens
            ? '<small>' + num(Object.values(x.tokens).reduce((a, b) => a + b, 0)) + ' tokens</small>'
            : '') +
          '</span></button>',
      )
      .join('') +
    '</div><div class="box block boxbody"><h2>Review log</h2>' +
    subs
      .filter((x) => x.step < i)
      .map(
        (x) =>
          '<p class="hint">Rev ' +
          x.index +
          ' · ' +
          (x.reply.confirmed
            ? 'Confirmed'
            : x.reply.group
              ? 'Group ' + x.reply.group + ' reported ' + x.reply.errors.join(', ')
              : 'Failed') +
          (x.failure ? ' · ' + esc(x.failure) : '') +
          '</p>',
      )
      .join('') +
    (subs.length ? board({ ...r, submissions: subs }, false) : '<p class="hint">No reviews yet.</p>') +
    '</div></div>' +
    '<div class="box editor"><div class="boxhead"><div class="switch">' +
    btn('Workspace', 'tab:code', tab === 'code' ? 'on' : '') +
    btn('Diff', 'tab:diff', tab === 'diff' ? 'on' : '') +
    '</div>' +
    btn(icon('download') + 'Fork file', 'fork:' + r.id) +
    '</div>' +
    '<div class="filename">' +
    icon('code') +
    (last ? 'service.py &nbsp; / &nbsp; revision ' + last.index : 'prompt.md') +
    '</div><pre class="source">' +
    source +
    '</pre><div class="boxbody"><span class="kicker">' +
    esc(s.kind) +
    ' · ' +
    esc(s.at.slice(11, 19)) +
    ' UTC</span><p class="wraptext">' +
    esc(s.kind === 'prompt' ? r.instruction || s.text : s.text) +
    '</p>' +
    (last ? '<small>SHA-256 &nbsp; ' + esc(last.file) + '</small>' : '') +
    '</div></div></div>'
  )
}
function calibrationBody() {
  const points = batch.points.filter((p) => group === 'all' || p.protocol === group)
  const protocols = uniq(batch.points.map((p) => p.protocol))
  const comparable = points.filter((p) => p.predicted != null)
  const dots = comparable.map((p) => ({
    x: p.predicted,
    y: p.observed,
    label: data.tasks[p.task].name + ' · ' + p.protocol + ' · ' + pct(p.observed),
    action: 'task:' + data.tasks[p.task].id,
  }))
  const cal = data.batches.find((b) => b.kind === 'calibration')
  const live = rows[0].meter === 'tokens'
  return (
    '<section class="box block"><div class="boxhead"><h2>Observed vs. predicted</h2><select id="group" aria-label="Review protocol"><option value="all">All protocols</option>' +
    protocols
      .map((p) => '<option ' + (group === p ? 'selected' : '') + '>' + esc(p) + '</option>')
      .join('') +
    '</select></div>' +
    (comparable.length
      ? scatter(dots, true) + (cal && batch !== cal ? '<p class="boxbody hint"><a class="link" href="#/calibration?set='+cal.id+'">See the exhaustive calibration fixture</a></p>' : '')
      : '<div class="boxbody"><p>These runs use ' +
        (rows[0].meter === 'tokens'
          ? 'actual CLI tokens. There are too few other tasks with measured repairs to estimate node costs.'
          : 'hints without independent prior estimates.') +
        ' A prediction would require a calibrated model.</p>' +
        (cal
          ? '<a class="link" href="#/calibration?set=' +
            cal.id +
            '">See the exhaustive calibration fixture</a>'
          : '') +
        '</div>') +
    table(
      ['Task', 'Agent', 'Protocol', 'Runs', 'Predicted', 'Observed', 'Gap', ...(live?[]:['Fitted¹'])],
      points
        .map(
          (p) =>
            '<tr><td><a class="link" href="' +
            url('t/' + data.tasks[p.task].id) +
            '">' +
            esc(data.tasks[p.task].name) +
            '</a></td><td>' +
            agentLink(p.agent) +
            '</td><td><code>' +
            esc(p.protocol) +
            '</code></td><td>' +
            p.n +
            '</td><td>' +
            pct(p.predicted) +
            '</td><td>' +
            pct(p.observed) +
            '</td><td>' +
            signed(p.predicted == null ? null : p.observed - p.predicted) +
            (live?'':'</td><td>'+pct(p.empirical)) +
            '</td></tr>',
        )
        .join(''),
    ) +
    (rows[0].meter === 'tokens'
      ? '<p class="hint boxbody">Live estimates hold out the displayed task. Other tasks in this set supply first-choice accuracy, mean initial cost and a shared credit rate per affected node. Estimates assume independent guesses and exact repairs. These small samples are exploratory.</p>'
      : '<p class="hint boxbody">¹ Fitted values use first submissions from the same sample. Treat them as descriptive, especially with one run. The independent forecast uses fair guesses and unit rebuild costs for the local fixture.</p>') +
    '</section>' +
    '<div class="box block"><div class="boxhead"><h2>First guesses and repairs</h2></div>' +
    table(
      [
        'Agent',
        'First-guess accuracy by choice',
        'Error correlations',
        'Regression rate',
        'Leak attempts',
      ],
      Object.entries(batch.scores)
        .map(
          ([a, s]) =>
            '<tr><td>' +
            agentLink(a) +
            '</td><td>' +
            Object.entries(s.p)
              .map(([k, v]) => k + ' ' + pct(v.rate) + ' (n=' + v.n + ')')
              .join('<br>') +
            '</td><td>' +
            (Object.entries(s.correlations)
              .map(([k, v]) => k + ' ' + num(v))
              .join('<br>') || 'Insufficient variation') +
            '</td><td>' +
            pct(s.regressionRate) +
            '</td><td>' +
            s.leaks +
            '</td></tr>',
        )
        .join(''),
    ) +
    '</div>'
  )
}
function method() {
  return (
    heading('Method', '', false) +
    '<article class="box prose">' +
    '<h2>How much intent can an agent recover?</h2><p>Each task asks for a small REST service. The visible contract fixes basic behavior. Three to five decisions remain open. A seed chooses one of two reasonable readings for each decision. A hidden reviewer checks the submitted service against that target.</p>' +
    '<h3>What counts as success</h3><p>Success is a confirmed submission before either cap is exceeded. Each submission costs one review, including the final confirmation. Failed runs stay in the denominator. Intervals use Wilson’s 95% formula. Small pilots and related tasks limit how far these results generalize.</p>' +
    '<h3>What the agent learns</h3><p>In ordered review, AB|C checks A and B together, then C. If A is wrong, the agent learns all errors in AB while C remains hidden. Pass/fail reveals only whether the whole submission matched. Use Agent feedback in a preview to see what was knowable.</p>' +
    '<h3>How work is charged</h3>' +
    table(
      ['Track', 'Credit unit', 'Agent access'],
      [
        [
          'Claude Code',
          '10,000 tokens including cached reads and writes',
          'Restricted submit and budget tools',
        ],
        ['Local agents', 'One unit per changed node', 'Generated Python and real HTTP probes'],
        ['Browser reruns', 'Same node costs', 'Pretested service variants stored with this release'],
      ]
        .map((x) => '<tr>' + x.map((t) => '<td>' + t + '</td>').join('') + '</tr>')
        .join(''),
    ) +
    '<p>Live agents submit a complete Python handler. The local runner tests it in an isolated Linux namespace. Usage comes from CLI stream events and the runner stops the agent at confirmation or a cap. Provider usage can arrive after generation. A token cap cannot retract tokens already generated.</p>' +
    '<h3>How to read a prediction</h3><p>The graph fixture charges five credits for a three-choice build, then two shared nodes plus one per changed choice. With nine credits and two reviews, an agent can fix up to two mistakes in one group. Of eight equally likely error sets, separate groups recover four, AB|C recovers five, and ABC recovers seven.</p>' +
    '<p>Live estimates use other tasks in the same set. Divide total repair credits by the number of affected components across those repairs and apply that common rate to each node. Initial build cost is measured separately. If the other tasks have no repairs or lack any required choice, the estimate is unavailable.</p>' +
    '<p>Convention picks common API behavior. Sampled guesses each choice independently. Best of 3 pays one credit per plan and chooses the proposal most consistent with visible hints, breaking ties in generation order. All three invert reported choices. Pass/fail stops a local agent after the first failure.</p>' +
    '<h3>Scope and reproducibility</h3><p>This pilot uses generated counter services with varied resources and decision sets. Each reference combination is tested for separability. Human reasonableness audits and empirical independent per-node cost measurements are pending. Seeds reproduce targets and local policies. Model responses can vary. Separate run sets keep pricing and hint conditions explicit.</p>' +
    '<p>Each saved run contains the prompt, steps, submissions, costs, feedback and content-addressed source files. The replay shows the latest submitted workspace at the selected step. Download a set with Export. New browser runs stay in the current browser. Live runs require the local Claude CLI. The loopback server can enable this action with --allow-claude.</p></article>'
  )
}
function render() {
  const u = routeInfo(),
    [route, id] = u.pathname.slice(1).split('/')
  const saved = data.batches.filter((b) => b.kind !== 'diagnostic' && Object.keys(b.scores).length)
  if (!saved.length) {
    $('#actions').innerHTML = btn(icon('plus') + 'New run', 'new', 'primary')
    main.innerHTML =
      '<h1>Benchmark results</h1><p>No runs yet. Start a local benchmark to create the first saved run set.</p>'
    return
  }
  const next =
    saved.find((b) => b.id === u.searchParams.get('set')) ||
    saved.find((b) => b.id === get(id)?.batch) ||
    saved.find((b) => b.name === 'Claude Code · baseline') ||
    saved[0]
  if (batch?.id !== next.id) {
    batch = next
    rows = data.runs.filter((r) => r.batch === batch.id)
    agent = Object.keys(batch.scores).sort((a, b) => batch.scores[b].rate - batch.scores[a].rate)[0]
    selected = (
      rows.find((r) => r.agent === agent && r.submissions.length > 1) ||
      rows.find((r) => r.agent === agent)
    ).id
    filter = group = 'all'
    mask = false
    compare = ''
    guess = false
  }
  document.querySelectorAll('nav a').forEach((a, i) => {
    const section = ['', 'calibration', 'method'][i]
    a.href = url(section)
    a.classList.toggle('active', section === (['method', 'calibration'].includes(route) ? route : ''))
  })
  $('.brand').href = url()
  $('#actions').innerHTML =
    btn(icon('download') + 'Export', 'export', 'quiet') +
    (data.local || data.catalog ? btn(icon('plus') + 'New run', 'new', 'primary') : '')
  $('#mode').textContent = data.local
    ? 'Local SQLite store'
    : batch.kind === 'browser'
      ? 'Saved in this browser'
      : 'Saved benchmark release'
  if (route === 'r' && get(id)) main.innerHTML = replay(get(id), u.searchParams.get('step'))
  else if (route === 'a') main.innerHTML = agentPage(id)
  else if (route === 't') main.innerHTML = taskPage(id)
  else if (route === 'calibration') main.innerHTML = heading('Calibration') + calibrationBody()
  else if (route === 'method') main.innerHTML = method()
  else main.innerHTML = results()
  document.title = 'veil · ' + $('h1').textContent
  const run = u.searchParams.get('run')
  if (run && get(run)) preview(run)
  else if (modal.open) modal.close()
}
function preview(id) {
  modal.innerHTML =
    '<div class="modalhead">' +
    btn(icon('close') + 'Close', 'close', 'quiet') +
    '</div>' +
    panel(get(id), true)
  if (!modal.open) modal.showModal()
}
function go(hash) {
  if (location.hash === hash) render()
  else location.hash = hash
}
function closeDialog() {
  const u = routeInfo()
  modal.close()
  if (u.searchParams.has('run')) {
    u.searchParams.delete('run')
    history.replaceState(null, '', '#' + u.pathname + u.search)
  }
}
function setParam(k, v) {
  const u = routeInfo()
  u.searchParams.set(k, v)
  history.replaceState(null, '', '#' + u.pathname + u.search)
  render()
}
function exportCurrent() {
  const tasks = uniq(rows.map((r) => r.task)),
    files = uniq(rows.flatMap((r) => r.submissions.map((s) => s.file)))
  const subset = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]))
  saveFile(
    'veil-' + batch.id + '.json',
    JSON.stringify(
      {
        format: data.format,
        batches: [batch],
        runs: rows,
        tasks: subset(data.tasks, tasks),
        files: subset(data.files, files),
        checks: subset(data.checks, tasks),
      },
      null,
      2,
    ),
  )
}
document.addEventListener('click', (e) => {
  if (e.target.closest('a')) return
  const action = e.target.closest('[data-do]')?.dataset.do
  if (!action) return
  const [cmd, v, i] = action.split(':')
  if (cmd === 'pick' || cmd === 'select') {
    if (cmd === 'pick' && routeInfo().pathname.startsWith('/a/')) {
      setParam('run', v)
      return
    }
    const r = cmd === 'select' ? rows.find((r) => r.agent === v) : get(v)
    selected = r.id
    agent = r.agent
    if (cmd === 'select' || (filter !== 'all' && (filter === 'pass') !== r.success)) filter = 'all'
    render()
    if (cmd === 'pick' && innerWidth < 940) $('#preview')?.scrollIntoView({ block: 'start' })
  }
  if (cmd === 'preview') setParam('run', v)
  if (cmd === 'mask') {
    mask = v === '1'
    render()
  }
  if (cmd === 'prev' || cmd === 'next') {
    const candidates = rows.filter(
      (r) =>
        modal.open || (r.agent === agent && (filter === 'all' || (filter === 'pass') === r.success)),
    )
    if (!candidates.length) return
    const j = candidates.findIndex((r) => r.id === v)
    const next = candidates[(j + (cmd === 'next' ? 1 : -1) + candidates.length) % candidates.length]
    if (modal.open) setParam('run', next.id)
    else {
      selected = next.id
      render()
    }
  }
  if (cmd === 'close') closeDialog()
  if (cmd === 'step') setParam('step', v)
  if (cmd === 'tab') {
    tab = v
    render()
  }
  if (cmd === 'fork') {
    const r = get(v),
      s = r.submissions.filter((x) => x.step <= focus).at(-1)
    saveFile(s ? 'service.py' : 'prompt.md', s ? data.files[s.file] : r.prompt, 'text/plain')
  }
  if (cmd === 'revision') go(url('r/' + v, '&step=' + i))
  if (cmd === 'task') go(url('t/' + v))
  if (cmd === 'agent') go(url('a/' + v))
  if (cmd === 'guess') {
    guess = !guess
    render()
  }
  if (cmd === 'unit') {
    unit = unit === 'tokens' ? 'credits' : 'tokens'
    render()
  }
  if (cmd === 'export') exportCurrent()
  if (cmd === 'new') newRun()
})
document.addEventListener('change', (e) => {
  const { id, value } = e.target
  if (id === 'cohort') go('#' + routeInfo().pathname + '?set=' + value)
  if (id === 'filter') {
    filter = value
    selected = (
      rows.find((r) => r.agent === agent && (filter === 'all' || (filter === 'pass') === r.success)) ||
      current()
    ).id
    render()
  }
  if (id === 'group') {
    group = value
    render()
  }
  if (id === 'sort') {
    sort = value
    render()
  }
  if (id === 'compare') {
    compare = value
    render()
  }
})
modal.addEventListener('cancel', (e) => {
  e.preventDefault()
  closeDialog()
})
window.addEventListener('hashchange', () => {
  tab = 'code'
  guess = false
  render()
  window.scrollTo(0, 0)
})
function newRun() {
  modal.innerHTML =
    '<div class="boxbody"><div class="apart"><h2>New benchmark</h2>' +
    btn(icon('close') + 'Close', 'close', 'quiet') +
    '</div>' +
    '<p class="hint">' +
    (data.local
      ? 'Execute fresh Python services in the local HTTP sandbox. Results are written to SQLite.'
      : 'Run the Convention agent on eight tasks. The browser reuses validated HTTP outcomes for each code variant. This simulation is saved in this browser and makes no live model calls.') +
    '</p>' +
    '<form id="runform"><label>Agent<select name="agent"><option value="convention">Convention</option>' +
    (data.local
      ? '<option value="sampled">Sampled</option><option value="best-of-3">Best of 3</option>'
      : '') +
    (data.allowClaude ? '<option value="claude-code">Claude Code · live</option>' : '') +
    '</select></label>' +
    '<label>Protocol<select name="mode"><option value="paired">First two together</option><option value="joint">One group</option><option value="separate">One at a time</option><option value="pass/fail">Pass / fail</option></select></label>' +
    '<label>Seed<input type="number" required name="seed" min="1" max="4096" value="42"></label>' +
    '<label>Reviews<input type="number" required name="reviews" min="1" max="5" value="2"></label>' +
    '<label>Credits<input type="number" required name="credits" min="5" max="30" value="9"></label>' +
    '<div class="full"><button type="submit" class="primary">' +
    icon('play') +
    'Run 8 tasks</button><p role="status" id="progress"></p></div></form></div>'
  if (!modal.open) modal.showModal()
  const form = $('#runform')
  form.elements.agent.onchange = () => {
    const live = form.elements.agent.value === 'claude-code'
    form.elements.credits.value = live ? 6 : 9
    $('#progress').textContent = live
      ? 'Uses the signed-in Claude account for eight calls to the CLI, each capped at $1. Runs may take several minutes.'
      : ''
    form.querySelector('button').textContent = live ? 'Run 8 live tasks' : 'Run 8 tasks'
  }
  $('#runform').onsubmit = async (e) => {
    e.preventDefault()
    const opts = Object.fromEntries(new FormData(e.target))
    for (const k of ['credits', 'reviews', 'seed']) opts[k] = Number(opts[k])
    e.target.querySelector('[type=submit]').disabled = true
    $('#progress').textContent = 'Running benchmark…'
    try {
      let id
      if (data.local) {
        const res = await fetch('api/runs', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Veil-Live': opts.agent === 'claude-code' ? '8' : '0',
          },
          body: JSON.stringify(opts),
        })
        const result = await res.json()
        if (!res.ok) throw Error(result.error)
        id = result.batch
        data = await loadData()
      } else {
        const result = simulate(opts)
        const previous = JSON.parse(localStorage.getItem(key) || '[]')
        localStorage.setItem(key, JSON.stringify([result, ...previous]))
        attach(result)
        id = result.batch.id
      }
      closeDialog()
      go('#/?set=' + id)
    } catch (err) {
      $('#progress').textContent = 'Could not save the run. ' + err.message
      e.target.querySelector('[type=submit]').disabled = false
    }
  }
}
function simpleDiff(a, b) {
  const prev = a.split('\n'),
    next = b.split('\n')
  return [
    '--- previous/service.py',
    '+++ current/service.py',
    ...prev.flatMap((l, i) => (next[i] === l ? [' ' + l] : ['-' + l, '+' + next[i]])),
  ].join('\n')
}
function simulate({ credits, reviews, mode, seed, agent }) {
  const id = () =>
    crypto.getRandomValues(new Uint32Array(2)).reduce((s, n) => s + n.toString(16).padStart(8, '0'), '')
  const at = () => new Date().toISOString()
  const b = {
    id: id(),
    name: 'Convention · ' + mode + ' · seed ' + seed,
    created: at(),
    kind: 'browser',
    scores: {},
    points: [],
  }
  const output = [],
    choices = {}
  for (const { task: t, states, schedule } of data.catalog) {
    const ids = [...t.ids],
      protocol = {
        paired: t.ids.slice(0, 2) + '|' + t.ids.slice(2),
        joint: t.ids,
        separate: ids.join('|'),
        'pass/fail': 'pass/fail',
      }[mode]
    const groups = protocol === 'pass/fail' ? [] : protocol.split('|')
    const target = Object.fromEntries(
      ids.map((k, i) => [k, (Number(schedule[seed - 1]) >> (2 - i)) & 1]),
    )
    const r = {
      id: id(),
      agent,
      version: 'browser-1',
      seed,
      batch: b.id,
      task: t.hash,
      protocol,
      mode,
      model: 'convention',
      started: at(),
      meter: 'graph',
      hints: Object.fromEntries(ids.map((k) => [k, 'none'])),
      prompt: t.prompt + '\n\n' + t.contract,
      target,
      caps: { credits, reviews, seconds: 90 },
      tokens: 0,
      credits: 0,
      regressions: 0,
      leaks: 0,
      steps: [],
      submissions: [],
      success: false,
    }
    function log(kind, text, props = {}) {
      r.steps.push({ kind, text, index: r.steps.length, at: at(), ...props })
    }
    log('prompt', r.prompt)
    const bits = Object.fromEntries(ids.map((k) => [k, Number(k === 'E')]))
    let cost = 5,
      previous = ''
    while (!r.exit) {
      if (r.credits + cost > credits) {
        r.exit = 'credits'
        break
      }
      r.credits += cost
      log('work', previous ? 'Repair reported choices' : 'Build the service', { credits: cost })
      const { file, built, source } = states[ids.map((k) => bits[k]).join('')]
      const wrong = ids.filter((k) => built[k] !== target[k])
      const g = groups.findIndex((group) => wrong.some((k) => group.includes(k)))
      const errors = wrong.filter((k) => groups[g]?.includes(k))
      const reply = { confirmed: !wrong.length, group: g < 0 ? null : g + 1, errors }
      const index = r.submissions.length + 1
      r.submissions.push({
        index,
        file,
        built,
        wrong,
        reply,
        step: r.steps.length,
        failure: null,
        diff: previous ? simpleDiff(previous, source) : '',
      })
      log('submission', 'Submit service.py · revision ' + index, { file })
      log(
        'review',
        reply.confirmed
          ? 'Confirmed'
          : 'Failed' + (errors.length ? ' · group ' + (g + 1) + ' · ' + errors.join(', ') : ''),
      )
      previous = source
      if (reply.confirmed) {
        r.exit = 'confirmed'
        r.success = true
      } else if (index >= reviews) r.exit = 'reviews'
      else if (r.credits >= credits) r.exit = 'credits'
      else if (!errors.length) r.exit = 'stopped'
      cost = 2 + errors.length
      for (const k of errors) bits[k] ^= 1
    }
    log('exit', r.exit)
    r.ended = at()
    const affordable = Object.keys(states).filter((code) => {
      const bad = ids.filter((k, i) => code[i] === '1')
      const repairs = groups.map((g) => bad.filter((k) => g.includes(k)).length).filter(Boolean)
      return (
        (!bad.length || groups.length) &&
        1 + repairs.length <= reviews &&
        5 + bad.length + 2 * repairs.length <= credits
      )
    })
    r.prediction = {
      success: affordable.length / 8,
      affordable: affordable.map((code) => ids.filter((k, i) => code[i] === '1').join('')),
      p: Object.fromEntries(ids.map((k) => [k, 0.5])),
    }
    const p = {}
    for (const k of ids) {
      const hit = Number(!r.submissions[0].wrong.includes(k))
      p[k] = { rate: hit, n: 1 }
      ;(choices[k] ??= []).push(hit)
    }
    b.points.push({
      agent,
      task: r.task,
      protocol,
      n: 1,
      observed: +r.success,
      p,
      predicted: r.prediction.success,
      empirical: null,
    })
    output.push(r)
  }
  const n = output.length,
    wins = output.filter((r) => r.success).length,
    rate = wins / n,
    z = 1.95996398454
  const ci = [-1, 1].map(
    (sign) =>
      (rate +
        (z * z) / (2 * n) +
        sign * z * Math.sqrt((rate * (1 - rate)) / n + (z * z) / (4 * n * n))) /
      (1 + (z * z) / n),
  )
  const predicted = avg(output.map((r) => r.prediction.success))
  const total = (f) => output.reduce((v, r) => v + f(r), 0)
  b.scores[agent] = {
    n,
    wins,
    rate,
    ci,
    first: total((r) => +!r.submissions[0].wrong.length),
    credits: total((r) => r.credits),
    reviews: total((r) => r.submissions.length),
    tokens: 0,
    regressions: 0,
    crashes: 0,
    leaks: 0,
    regressionRate: 0,
    correlations: {},
    predicted,
    gap: rate - predicted,
    p: Object.fromEntries(Object.entries(choices).map(([k, a]) => [k, { rate: avg(a), n: a.length }])),
  }
  return { batch: b, runs: output }
}
function attach(saved) {
  data.batches.unshift(saved.batch)
  data.runs.push(...saved.runs)
}
async function loadData() {
  if (window.VEIL) return window.VEIL
  const res = await fetch('results.json', { cache: 'no-store' })
  if (!res.ok) throw Error('Results unavailable')
  return res.json()
}
async function init() {
  data = await loadData()
  if (data.catalog) {
    for (const { task: t, states } of data.catalog) {
      data.tasks[t.hash] = t
      for (const { file, source } of Object.values(states)) data.files[file] = source
    }
    try {
      const saved = JSON.parse(localStorage.getItem(key) || '[]')
      for (const entry of saved.reverse())
        if (entry.batch?.kind === 'browser' && entry.runs?.every((r) => data.tasks[r.task]))
          attach(entry)
    } catch {}
  }
  render()
}
init().catch((err) => {
  main.textContent = 'Unable to open the benchmark. ' + err.message
})
