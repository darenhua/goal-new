"""Post-run HTTP evidence. This module is never used by a model or by scoring."""

import argparse
import hashlib
import json
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from run_veil import ROOT, Store, generate, public_reply
from veil.report import verify
from veil.reviewer import classify, probes, request_all

VERSION = "id-reuse/1"
ARMS = {
    "claude-code": "direct",
    "realizing-intent": "team",
    "realizing-intent-alternatives": "alternatives",
}
ARCHIVE = ROOT / "evidence/combined.sqlite3"
OUT = ROOT / "eval/trace-review.json"


def require(ok, why):
    if not ok:
        raise ValueError(why)


def sha(text):
    return hashlib.sha256(text.encode()).hexdigest()


def challenges(resource):
    """Fresh instances separate the nonempty and empty collection cases."""
    path = "/" + resource

    def create(name, n):
        return ("POST", path, dict(name=name, count=n))

    def remove(k):
        url = path + "/" + str(k)
        return [("DELETE", url, {}), ("GET", url, {})]

    return [
        [
            create("Juniper", 5),
            create("Maple", 3),
            create("Pine", 2),
            *remove(3),
            create("Cedar", 6),
        ],
        [create("Oak", 8), *remove(1), create("Elm", 9)],
    ]


def replay(source, calls):
    rows, failure = request_all(source, calls)
    require(not failure, "Diagnostic could not run: " + str(failure))
    require(len(rows) == len(calls), "Missing response")
    return rows


def inspect(job):
    run, task, sub, source = job
    require(sha(source) == sub["file"], "Source hash mismatch")
    resource = task["resource"]
    calls = probes(resource)
    rows = replay(source, calls)
    built, failure = classify(task["ids"], rows)
    require(
        (built, failure) == (sub["built"], sub["failure"]),
        "Original grade no longer reproducible",
    )
    wrong = sorted(k for k, v in built.items() if run["target"][k] != v)
    require(wrong == sorted(sub["wrong"]), "Grade does not match the target")
    transcripts = []
    for trace in challenges(resource):
        observed = replay(source, trace)
        transcripts.append(
            [
                dict(method=m, path=path, body=body, status=status, result=result)
                for (m, path, body), (status, result) in zip(trace, observed)
            ]
        )
    return dict(
        revision=sub["index"],
        file=sub["file"],
        source=source,
        diff=sub["diff"],
        reply=public_reply(sub["reply"]),
        wrong=wrong,
        built=built,
        failure=failure,
        # Preserve every actual request. A failed global check can mask a
        # successful operation, so a null choice is not a behavior diagnosis.
        http=[
            dict(method=m, path=p, body=b, status=s, result=r)
            for (m, p, b), (s, r) in zip(calls, rows)
        ],
        challenges=transcripts,
    )


def packet(data, *, archive=False):
    rows, jobs, ids = [], [], set()
    batch_ids = {b["id"] for b in data["batches"]}
    for r in data["runs"]:
        if r["agent"] == "synthetic":
            continue
        task = data["tasks"][r["task"]]
        require(r["agent"] in ARMS, "Unexpected live agent")
        require(
            generate(task["index"], 3) == task and r["task"] == task["hash"],
            "Unrecognized task version",
        )
        require(
            re.fullmatch("[a-f0-9]{16}", r["id"])
            and r["id"] not in ids
            and r["batch"] in batch_ids,
            "Invalid episode identity",
        )
        ids.add(r["id"])
        row = dict(
            id=r["id"],
            batch=r["batch"],
            arm=ARMS[r["agent"]],
            resource=task["resource"],
            task=task["hash"],
            protocol=r["protocol"],
            target=r["target"],
            choices=task["choices"],
            prompt=r["prompt"],
            meterIncomplete=any(s.get("incomplete") for s in r["steps"]),
            success=r["success"],
            exit=r["exit"],
            attempts=[],
        )
        rows.append(row)
        for i, s in enumerate(r["submissions"], 1):
            require(i == s["index"], "Wrong revision")
            jobs.append((r, task, s, data["files"][s["file"]]))
    require(rows, "No live episodes")
    by_id = {r["id"]: r for r in rows}
    with ThreadPoolExecutor(4) as pool:
        for (r, *_), attempt in zip(jobs, pool.map(inspect, jobs)):
            by_id[r["id"]]["attempts"].append(attempt)
    if archive:
        require(len(rows) == 48 and len(jobs) == 81, "Incomplete reference archive")
    return dict(format=VERSION, origin="archive" if archive else "local", rows=rows)


def save(data, path, *, archive=False):
    result = packet(data, archive=archive)
    raw = json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n"
    if archive:
        path.write_text(raw)
    else:
        with path.open("x") as f:
            f.write(raw)
    count = sum(len(r["attempts"]) for r in result["rows"])
    print(f"Trace review · {count} submissions · {2 * count} isolated ID checks")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    require(args.db.is_file(), "Choose a saved evaluation database")
    require(not args.out.exists(), "Choose an unused output path")
    db = Store(args.db).read()
    verify(db, regrade=True)
    save(db, args.out)
