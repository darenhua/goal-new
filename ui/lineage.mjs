import { lineage, priorAttempts } from '../lib/lineage.mjs'
import { outcome, ref } from '../lib/records.mjs'
import { observed } from './observation.mjs'
import { $, $$, action, badge, e, options, refBtn, select, short, tone } from './common.mjs'

const status = {
  accept: 'Accepted',
  reverify: 'Reverified',
  reject: 'Rejected',
  supersede: 'Superseded',
  'complete-investigation': 'Finding',
  unresolved: 'Unresolved',
  pending: 'Pending',
}
function described(n) {
  if (n.current && !n.status.ok) return badge('Needs review', 'warn')
  if (['accept', 'reverify'].includes(n.disposition) && !n.current)
    return badge(n.disposition === 'reverify' ? 'Earlier proof' : 'Earlier')
  return badge(status[n.disposition], tone(n.disposition))
}
function version(node) {
  return node.candidate
    ? 'Output v' + node.candidate.rev
    : node.disposition === 'complete-investigation'
      ? 'Evidence'
      : 'No output'
}

// Ownership determines horizontal distance. Order each column by the
// average position of its consumers. No spatial layout implies a time axis.
function draw(graph) {
  const layers = []
  for (const node of graph.nodes) (layers[node.depth] ??= []).push(node)
  const depth = layers.length - 1
  const w = depth > 1 ? 186 : 218,
    h = depth > 1 ? 80 : 88,
    dx = depth > 1 ? 264 : 342,
    dy = depth > 1 ? 92 : 110,
    pad = 22
  const rows = layers.reduce((n, layer) => Math.max(n, layer.length), 0)
  const width = 2 * pad + depth * dx + w,
    height = 2 * pad + (rows - 1) * dy + h + 24
  const positions = new Map(),
    users = new Map()
  const inputs = new Map(),
    outputs = new Map()
  for (const edge of graph.edges) {
    if (!users.has(edge.from)) users.set(edge.from, new Set())
    users.get(edge.from).add(edge.to)
    if (!inputs.has(edge.to)) inputs.set(edge.to, [])
    if (!outputs.has(edge.from)) outputs.set(edge.from, [])
    inputs.get(edge.to).push(edge)
    outputs.get(edge.from).push(edge)
  }
  const centers = new Map()
  let cards = ''
  for (const [level, items] of layers.entries()) {
    const x = pad + (depth - level) * dx
    if (level) {
      for (const n of items) {
        const targets = [...users.get(n.id)]
        centers.set(n.id, targets.reduce((tot, k) => tot + positions.get(k).y, 0) / targets.length)
      }
      items.sort((a, b) => centers.get(a.id) - centers.get(b.id) || a.openedAt - b.openedAt)
    }
    const label =
      level === 0
        ? graph.scope === 'versions'
          ? 'Committed outputs'
          : 'Recorded outcomes'
        : level === 1
          ? 'Direct contributions'
          : 'Depth ' + level
    cards += '<div class="map-column" style="left:' + x + 'px">' + e(label) + '</div>'
    for (const [i, n] of items.entries()) {
      const y = pad + 24 + ((rows - items.length) / 2 + i) * dy
      positions.set(n.id, { x, y })
      const shared = n.partOf.length > 1
      const details = described(n)
      cards +=
        '<button class="map-node' +
        (shared ? ' shared' : '') +
        (n.current && !n.status.ok ? ' map-stale' : '') +
        '" type="button" data-producer="' +
        e(n.id) +
        '" aria-pressed="false" title="' +
        e(n.title + ' · ' + n.id) +
        '" style="top:' +
        y +
        'px;left:' +
        x +
        'px;width:' +
        w +
        'px;height:' +
        h +
        'px">' +
        '<span class="map-head"><span>' +
        e(version(n)) +
        '</span>' +
        details +
        '</span><b>' +
        e(n.title) +
        '</b>' +
        (shared ? '<span class="map-repeat">Shared ×' + n.partOf.length + '</span>' : '') +
        '<span class="meta">' +
        e(n.id) +
        '</span></button>'
    }
  }
  for (const [sets, key] of [
    [inputs, 'from'],
    [outputs, 'to'],
  ]) {
    for (const links of sets.values()) links.sort((a, b) => positions.get(a[key]).y - positions.get(b[key]).y)
  }
  const port = (point, links, edge) =>
    point.y + h / 2 + ((links.indexOf(edge) + 0.5) / links.length - 0.5) * (h - 16)
  const shared = new Set(graph.nodes.filter((n) => n.partOf.length > 1).map((n) => n.id))
  const required = new Set([
    ...graph.versions,
    ...graph.nodes.filter((n) => n.partOf.length).map((n) => n.id),
  ])
  const paths = graph.edges
    .map((edge, i) => {
      const a = positions.get(edge.from),
        b = positions.get(edge.to)
      const ax = a.x + w,
        bx = b.x,
        ay = port(a, outputs.get(edge.from), edge),
        by = port(b, inputs.get(edge.to), edge)
      const mid = (ax + bx) / 2
      const color =
        edge.outcome === 'unresolved'
          ? 'unresolved'
          : edge.use === 'evidence'
            ? 'finding'
            : shared.has(edge.from) && required.has(edge.to)
              ? 'shared'
              : 'required'
      return (
        '<g data-link="' +
        i +
        '" class="' +
        color +
        '"><path d="M' +
        ax +
        ' ' +
        ay +
        ' C' +
        mid +
        ' ' +
        ay +
        ',' +
        mid +
        ' ' +
        by +
        ',' +
        (bx - 7) +
        ' ' +
        by +
        '"/>' +
        '<circle cx="' +
        ax +
        '" cy="' +
        ay +
        '" r="3"/><polygon points="' +
        bx +
        ',' +
        by +
        ' ' +
        (bx - 8) +
        ',' +
        (by - 4) +
        ' ' +
        (bx - 8) +
        ',' +
        (by + 4) +
        '"/></g>'
      )
    })
    .join('')
  return (
    '<div class="map-pane" role="group" aria-label="Actual contributions by producing Bet"><div class="map-field" style="height:' +
    height +
    'px;width:' +
    width +
    'px"><svg aria-hidden="true" width="' +
    width +
    '" height="' +
    height +
    '">' +
    paths +
    '</svg>' +
    cards +
    '</div></div>'
  )
}

function detail(app, graph, node) {
  const o = outcome(app.s, node.id)
  const links = graph.edges.filter((edge) => edge.from === node.id || edge.to === node.id)
  const used = links
    .map((edge) => {
      const source = edge.from === node.id
      const other = source ? edge.to : edge.from
      const use = edge.outcome === 'unresolved' ? 'Unresolved' : edge.use === 'part' ? 'Part' : 'Evidence'
      return (
        '<div class="map-use"><div>' +
        badge(use, edge.use === 'evidence' ? 'purple' : '') +
        ' ' +
        (source ? 'Used by' : 'From') +
        ' ' +
        action('result', other, other, 'link') +
        '</div>' +
        refBtn(edge.delivery) +
        '</div>'
      )
    })
    .join('')
  const earlier = node.priorBet
    ? '<div><h4>Earlier attempts in this branch</h4>' +
      priorAttempts(app.s, node.id)
        .map((p) => action('result', p.id + ' · ' + status[p.disposition], p.id, 'link', 'time'))
        .join('') +
      '</div>'
    : ''
  const intent =
    !app.past && app.s.bindings[node.problem].retention !== 'archived'
      ? action('lineage-intent', 'Add intent here', node.id, 'outline-btn', 'plus')
      : ''
  const shared =
    node.partOf.length > 1
      ? '<p class="map-shared"><strong>Shared across ' +
        node.partOf.length +
        ' versions.</strong> The same accepted result contributed through required parts each time.</p>'
      : ''
  const state = node.current
    ? node.status.ok
      ? badge('Applicable', 'good')
      : badge('Needs review', 'warn') + '<small>' + e(node.status.reason) + '</small>'
    : ['accept', 'reverify'].includes(node.disposition)
      ? '<small>Earlier version. Feedback starts on this exact revision. To change the current requirement, revise a criterion.</small>'
      : ''
  const decision = badge(status[node.disposition], tone(node.disposition))
  return (
    '<div><small>Selected attempt</small><h3>' +
    e(node.title) +
    '</h3><div class="actions">' +
    refBtn(node.candidate ?? (o && ref(o)) ?? { id: node.id, rev: 1 }) +
    decision +
    state +
    '</div></div>' +
    shared +
    '<div class="actions">' +
    action('result', 'Open Results', node.id, 'primary', 'result') +
    intent +
    '</div>' +
    '<div class="map-observation">' +
    observed(app.s, o, false, 190) +
    '</div>' +
    (links.length
      ? '<div><h4>Exact Returns</h4>' + used + '</div>'
      : '<p>No Returns connect to this attempt in the current view.</p>') +
    earlier
  )
}

// Follow ancestors and descendants separately. Traversing an undirected
// component would accidentally highlight siblings as dependencies.
function pathsThrough(graph, id) {
  const edges = new Set(),
    nodes = new Set([id])
  for (const [from, to] of [
    ['from', 'to'],
    ['to', 'from'],
  ]) {
    const next = new Map()
    for (const [i, edge] of graph.edges.entries()) {
      if (!next.has(edge[from])) next.set(edge[from], [])
      next.get(edge[from]).push([i, edge[to]])
    }
    const todo = new Set([id])
    for (const item of todo)
      for (const [i, target] of next.get(item) ?? []) {
        edges.add(i)
        nodes.add(target)
        todo.add(target)
      }
  }
  return { edges, nodes }
}

export const contributions = {
  contributionIntent(b) {
    if (!this.editing) return
    this.addIntent(outcome(this.s, b.id)?.candidate ?? ref(b))
  },
  contributionMap() {
    const first = lineage(this.s, this.p)
    if (!first.nodes.length)
      return this.modal('Trace contributions', '<p>No outcomes recorded at this Problem yet.</p>')
    const scopes = [
      ...(first.versions.length ? [['versions', 'Committed versions · ' + first.versions.length]] : []),
      ['attempts', 'All recorded outcomes · ' + first.attempts.length],
    ]
    this.modal(
      'Trace contributions · ' + this.problem.title,
      '<div class="map-controls">' +
        select('map-scope', 'Show', scopes, first.scope) +
        select('map-attempt', 'Focus on an attempt', []) +
        '</div>' +
        '<div id="contributions"></div>',
      null,
      '',
      'lineage-dialog',
    )
    const area = $('#contributions'),
      picker = $('[name=map-attempt]'),
      scope = $('[name=map-scope]')
    const render = (graph) => {
      this.picker.classList.toggle(
        'map-deep',
        graph.nodes.some((n) => n.depth > 1),
      )
      const chosen =
        graph.nodes.find((n) => n.id === picker.value) ??
        graph.nodes.find((n) => n.partOf.length > 1) ??
        graph.nodes.find((n) => n.id === graph.roots.at(-1))
      picker.innerHTML = options(
        graph.nodes.map((n) => [n.id, short(n.title, 34) + ' · ' + version(n) + ' · ' + n.id]),
        chosen.id,
      )
      const legends = [
        ['required', 'Required part'],
        ['shared', 'Shared result'],
        ['finding', 'Evidence'],
        ['unresolved', 'Unresolved'],
      ]
      const legend = legends
        .filter(([kind]) =>
          kind === 'required'
            ? graph.edges.some((e) => e.use === 'part' && e.outcome === 'accepted')
            : kind === 'shared'
              ? graph.nodes.some((n) => n.partOf.length > 1)
              : kind === 'finding'
                ? graph.edges.some((e) => e.use === 'evidence')
                : graph.edges.some((e) => e.outcome === 'unresolved'),
        )
        .map(([c, l]) => '<span class="' + c + '">' + e(l) + '</span>')
        .join('')
      area.innerHTML =
        '<div class="map-layout"><div class="map-explore">' +
        draw(graph) +
        '<div class="map-legend">' +
        legend +
        '<button type="button" class="btn outline-btn" id="map-fit">Fit map</button></div><small>' +
        (graph.edges.length
          ? 'Choose a result to follow its use from left to right. Arrows show recorded Returns. Earlier attempts are listed separately.'
          : 'Each card is a separate attempt. Choose one to inspect its origin and observed result.') +
        '</small></div><section class="map-detail" aria-live="polite"></section></div>'
      const buttons = $$('[data-producer]', area)
      const pane = $('.map-pane', area),
        field = $('.map-field', area),
        fit = $('#map-fit')
      let scale = 1
      const focus = (id, scroll) => {
        const node = graph.nodes.find((n) => n.id === id)
        const path = pathsThrough(graph, id)
        picker.value = id
        for (const el of buttons) {
          const name = el.dataset.producer,
            active = name === id
          el.setAttribute('aria-pressed', String(active))
          el.classList.toggle('map-related', path.nodes.has(name))
          if (active && scroll) {
            pane.scrollLeft = scale * (el.offsetLeft + el.offsetWidth / 2) - pane.clientWidth / 2
            pane.scrollTop = scale * (el.offsetTop + el.offsetHeight / 2) - pane.clientHeight / 2
          }
        }
        for (const el of $$('[data-link]', area))
          el.classList.toggle('map-related', path.edges.has(+el.dataset.link))
        $('.map-detail', area).innerHTML = detail(this, graph, node)
      }
      fit.onclick = () => {
        scale =
          scale === 1
            ? Math.min(1, pane.clientWidth / field.offsetWidth, pane.clientHeight / field.offsetHeight)
            : 1
        field.style.zoom = String(scale)
        fit.textContent = scale === 1 ? 'Fit map' : 'Full size'
        focus(picker.value, true)
      }
      fit.hidden = pane.scrollHeight <= pane.clientHeight && pane.scrollWidth <= pane.clientWidth
      for (const el of buttons) el.onclick = () => focus(el.dataset.producer, false)
      picker.onchange = () => focus(picker.value, true)
      focus(chosen.id, true)
    }
    scope.onchange = () => render(lineage(this.s, this.p, scope.value))
    render(first)
  },
}
