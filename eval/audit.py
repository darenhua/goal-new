"""Match the archived controller and grader code, and replay public context.
No network access, model calls or changes to the scored database.
"""

import json
import subprocess
from collections import Counter

from run_veil import ROOT, VEIL, digest, public_reply


def archive_hashes(archive):
    base = ROOT / "evidence" / archive
    files = []
    for directory, pattern in [
        ("agents", "*.mjs"),
        ("lib", "*.mjs"),
        ("tools", "author.mjs"),
        ("eval", "run_veil.py"),
        ("eval", "episode.mjs"),
    ]:
        files.extend(sorted((base / directory).glob(pattern)))
    source = {str(f.relative_to(base)): digest(f.read_text()) for f in files}
    grader = {
        f.name: digest(f.read_text()) for f in sorted((VEIL / "veil").glob("*.py"))
    }
    return {
        "controller": digest(json.dumps(source, sort_keys=True)),
        "grader": digest(json.dumps(grader, sort_keys=True)),
    }


def audit_input(data, r, task, archive):
    groups = []
    subs = {s["step"]: s for s in r["submissions"]}
    start = 0
    for end in sorted(set(subs) | {len(r["steps"])}):
        steps = r["steps"][start:end]
        start = end
        contexts = [s["contextHash"] for s in steps if s["kind"] == "meter"]
        items = [s["candidate"] for s in steps if "candidate" in s]
        roles = [
            dict(
                role=s["role"],
                client="claude",
                model=s["model"],
                usage=s["measurement"],
                usd=s.get("usd"),
                promptHash=s.get("promptHash"),
            )
            for s in steps
            if "measurement" in s
        ]
        if not contexts and not roles and end not in subs and not items:
            continue
        if len(contexts) != 1:
            raise ValueError("Missing or duplicate public context")
        role_names = [t["role"] for t in roles]
        if archive == "alternatives":
            legal = [["worker"]] if not groups else [[]]
        elif groups:
            legal = [["worker"]]
        else:
            first = ["coordinator", "worker", "reviewer"]
            legal = [first, first + ["worker", "reviewer"]]
        if role_names not in legal:
            raise ValueError("Unexpected role sequence")
        record = dict(contextHash=contexts[0], roles=roles, candidates=items)
        if end in subs:
            sub = subs[end]
            source = data["files"][sub["file"]]
            if archive == "frozen" and not any(d["source"] == source for d in items):
                raise ValueError("No worker draft matches the submission")
            record.update(source=source, reply=public_reply(sub["reply"]))
        groups.append(record)
    return dict(archive=archive, task=task, groups=groups)


def replay_context(data, r, task, archive):
    inputs = audit_input(data, r, task, archive)
    result = subprocess.run(
        ["node", str(ROOT / "eval" / "audit.mjs")],
        input=json.dumps(inputs),
        text=True,
        capture_output=True,
        timeout=15,
    )
    if result.returncode:
        raise ValueError(
            f"Archive replay failed for {task['resource']}\n{result.stderr[-1500:]}"
        )
    checks = json.loads(result.stdout)
    verified = Counter(t["role"] for c in checks for t in c["turns"] if t["matched"])
    missing = Counter(t["role"] for c in checks for t in c["turns"] if not t["matched"])
    return dict(
        contexts=len(checks),
        matched=sum(verified.values()),
        unavailable=sum(missing.values()),
        byRole=dict(verified),
        missingByRole=dict(missing),
    )
