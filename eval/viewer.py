"""Extend only the generated HTML with local agent labels and staged files.

The evaluator, original checkout, embedded snapshots, metadata and grades
stay untouched. Fail if a change in the upstream viewer needs review.
"""

import json
from pathlib import Path


def split_payload(source):
    # The companion grader visits choices in set order in one derived map.
    # Keep the original order everywhere else. Adapt the viewer code only,
    # never matching template strings inside a submitted service.
    head, assignment, rest = source.partition("<script>window.VEIL=")
    if not assignment:
        raise ValueError("Missing embedded benchmark data")
    data, offset = json.JSONDecoder().raw_decode(rest)
    for run in data["runs"]:
        prediction = run.get("prediction")
        if prediction and isinstance(prediction.get("samples"), dict):
            prediction["samples"] = dict(sorted(prediction["samples"].items()))
    raw = json.dumps(data, separators=(",", ":"), ensure_ascii=False).replace(
        "<", "\\u003c"
    )
    return head + assignment + raw, rest[offset:]


def export(store, dest, batch=None):
    from veil.report import export as publish

    dest = Path(dest)
    dest.parent.mkdir(parents=True, exist_ok=True)
    publish(store, dest, batch)
    if dest.suffix != ".html":
        return
    prefix, html = split_payload(dest.read_text())

    def adjust(src, replacement, expected=1):
        nonlocal html
        if html.count(src) != expected:
            raise ValueError("This veil viewer needs a new rendering adapter")
        html = html.replace(src, replacement)

    adjust(
        "const key = 'veil.workspace.v2'",
        """const key = 'realizing-intent.simulations.v1.' + window.VEIL.batches.map(b=>b.id).sort().join('.')
function warnVolatile(){
  if(document.getElementById('volatile'))return
  const warning=document.createElement('p')
  warning.id='volatile'
  warning.className='wrap hint'
  warning.setAttribute('role','status')
  warning.textContent='Browser storage unavailable. New simulations remain in this tab until reload. The recorded benchmark is unchanged.'
  document.querySelector('header').after(warning)
}""",
    )
    adjust(
        """        const previous = JSON.parse(localStorage.getItem(key) || '[]')
        localStorage.setItem(key, JSON.stringify([result, ...previous]))""",
        """        try{
          const previous = JSON.parse(localStorage.getItem(key) || '[]')
          localStorage.setItem(key, JSON.stringify([result, ...previous]))
        }catch{warnVolatile()}""",
    )
    adjust(
        "This simulation is saved in this browser and makes no live model calls.",
        "This simulation uses browser storage when available. It makes no model calls and does not change the recorded cohorts.",
    )
    adjust(
        "const names = {",
        """const names = {
  'realizing-intent':'Realizing Intent · team',
  'realizing-intent-alternatives':'Realizing Intent · alternatives',""",
    )
    adjust("esc(b.name)", "esc(displayBatch(b))", 2)
    adjust(
        "const exits = {",
        """const displayBatch = b => b.name !== 'Realizing Intent · ordered HTTP' ? b.name :
  b.settings?.policy==='alternatives' ? 'One worker · alternatives' :
  b.id==='f153c3f71eb74d6f' ? 'Frozen team · ordered HTTP' :
  b.id==='4a325f70e49c41ea' ? 'Development pilot · ordered HTTP' : 'Local team · ordered HTTP'
const exits = {""",
    )
    adjust(
        "const content = last ? data.files[last.file] : r.prompt",
        "const staged = s.candidate?.source, content = staged ?? (last ? data.files[last.file] : r.prompt)",
    )
    adjust(
        "(last ? 'service.py &nbsp; / &nbsp; revision '",
        "(staged ? 'Worker draft · turn ' + esc(s.candidate.turn) : last ? 'service.py &nbsp; / &nbsp; revision '",
    )
    adjust(
        "(last ? '<small>SHA-256 &nbsp; '",
        "(staged ? '<small>Draft snapshot · '+esc(s.candidate.snapshot)+'</small>' : last ? '<small>SHA-256 &nbsp; '",
    )
    adjust(
        "saveFile(s ? 'service.py' : 'prompt.md', s ? data.files[s.file] : r.prompt, 'text/plain')",
        """const draft = r.steps[focus]?.candidate?.source
    saveFile(draft ? 'draft.py' : s ? 'service.py' : 'prompt.md', draft ?? (s ? data.files[s.file] : r.prompt), 'text/plain')""",
    )
    adjust(
        "    timeline(r, i) +",
        """    (r.steps.some(step=>step.incomplete) ? '<p class="hint">Incomplete provider accounting. Only known token charges are shown.</p>' : '') +
    timeline(r, i) +""",
    )
    adjust(
        "stat(live ? 'Tokens' : 'Prediction'",
        "stat(live ? (rs.some(r=>r.steps.some(step=>step.incomplete))?'Known tokens':'Tokens') : 'Prediction'",
    )
    adjust(
        "    ' confirmed</p><small>' +",
        """    ' confirmed</p><small>' +
    (rs.some(r=>r.steps.some(step=>step.incomplete)) ? 'Includes incomplete meters. Totals are partial. ' : '') +""",
    )
    dest.write_text(prefix + html)
