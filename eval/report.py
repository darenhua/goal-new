"""Verify graded sources first. Generate safe educational views in a separate pass."""

import argparse
import hashlib
import json
import re
from collections import Counter, defaultdict
from datetime import datetime
from itertools import product
from pathlib import Path

from audit import archive_hashes, replay_context
from run_veil import (
    CAPS,
    DEFAULT,
    RATE,
    ROOT,
    call,
    digest,
    instruction,
    public_reply,
    safe_task,
)
from trace_review import OUT as TRACE_OUT
from trace_review import save as save_traces
from veil.report import verify
from veil.reviewer import grade
from veil.runner import make_target, protocol_for
from veil.store import Store
from veil.tasks import generate
from viewer import export

PILOT = "4a325f70e49c41ea"
VALIDATION = "f153c3f71eb74d6f"
ALTERNATIVES = "3356f5beb0814b71"
EVIDENCE = ROOT / "evidence/combined.sqlite3"
CALIBRATION = "a3b07b99a38249be"
ARMS = {"claude-code": "direct", "realizing-intent": "team"}
ALT_ARMS = {"claude-code": "direct", "realizing-intent-alternatives": "team"}
ARCHIVES = {VALIDATION: "frozen", ALTERNATIVES: "alternatives"}


def require(value, message):
    if not value:
        raise ValueError(message)


def validate_calibration(data, calibration):
    runs = [r for r in data["runs"] if r["batch"] == calibration]
    expected = {
        (p, tuple(k for k, x in zip("ABC", e) if x))
        for p in ["A|B|C", "AB|C", "ABC"]
        for e in product((0, 1), repeat=3)
    }
    output = []
    for r in runs:
        require(
            r["agent"] == "synthetic"
            and r["meter"] == "graph"
            and r["caps"]["credits"] == 9
            and r["caps"]["reviews"] == 2,
            "Wrong calibration budget",
        )
        require(r["task"] == generate(0, 3)["hash"], "Calibration task changed")
        errors = r["submissions"][0]["wrong"]
        key = (r["protocol"], tuple(sorted(errors)))
        require(key in expected, "Unexpected calibration case")
        expected.remove(key)
        first = next(
            (
                set(group) & set(errors)
                for group in r["protocol"].split("|")
                if set(group) & set(errors)
            ),
            set(),
        )
        paid = bool(first and len(first) <= 2)
        require(
            r["credits"] == (7 + len(first) if paid else 5)
            and len(r["submissions"]) == 1 + int(paid),
            "Wrong synthetic costs",
        )
        require(
            r["success"] == (not errors or (paid and first == set(errors))),
            "Incorrect synthetic outcome",
        )
        output.append(
            dict(
                protocol=r["protocol"],
                errors=errors,
                success=r["success"],
                id=r["id"],
                credits=r["credits"],
                reviews=len(r["submissions"]),
            )
        )
    require(not expected, "Missing calibration cases")
    return output


def validate_batch(data, batch, indices, seed, policy="team"):
    meta = next((b for b in data["batches"] if b["id"] == batch), None)
    require(
        meta and meta["kind"] == "live", "Choose the intended live batch explicitly"
    )
    runs = [r for r in data["runs"] if r["batch"] == batch]
    agents = ALT_ARMS if policy == "alternatives" else ARMS
    wanted = {(generate(i, 3)["hash"], agent) for i in indices for agent in agents}
    require(
        len(runs) == len(wanted) == meta["planned"],
        "Incomplete or duplicate paired batch",
    )
    if batch in ARCHIVES:
        config = meta.get("settings") or {}
        versions = config.get("versions") or {}
        required = archive_hashes(ARCHIVES[batch])
        require(
            all(versions.get(k) == v for k, v in required.items()),
            "Archived controller or grader digest differs",
        )
        require(
            config.get("caps") == CAPS and config.get("rate") == RATE,
            "Frozen meter settings missing or changed",
        )
    if meta.get("settings"):
        setup = meta["settings"]
        require(
            set(setup["indices"]) == set(indices)
            and setup["seed"] == seed
            and setup.get("policy", "team") == policy
            and setup["paired"],
            "Wrong frozen batch",
        )
    resolved = defaultdict(set)
    for r in runs:
        key = (r["task"], r["agent"])
        require(key in wanted, "Wrong agent, task or duplicate run")
        wanted.remove(key)
        require(
            r["meter"] == "tokens" and r["tokenRate"] == RATE and r["caps"] == CAPS,
            "Meter or cap changed",
        )
        require(
            r["seed"] == seed
            and r["protocol"] == protocol_for(data["tasks"][r["task"]]["ids"], "paired")
            and set(r["hints"].values()) == {"none"},
            "Non-matched conditions",
        )
        task = data["tasks"][r["task"]]
        require(r["target"] == make_target(task, seed), "Wrong target for seed")
        require(
            r["model"].startswith("claude-haiku") or r["model"] == "haiku",
            "Model changed",
        )
        if r["model"] != "haiku":
            resolved[r["task"]].add(r["model"])
        if batch in ARCHIVES:
            for s in r["steps"]:
                if "measurement" not in s:
                    continue
                if s.get("failed") and not s["measurement"] and s["model"] == "haiku":
                    continue
                resolved[r["task"]].add(s.get("model"))
            require(
                r["model"] != "haiku"
                or any(
                    s.get("failed") and not s.get("measurement") for s in r["steps"]
                ),
                "Missing resolved model",
            )
        require(
            r["success"] == (r["exit"] == "confirmed") and not r["leaks"],
            "Invalid terminal status",
        )
    require(not wanted, "Missing arms")
    if batch in ARCHIVES:
        require(
            len(resolved) == len(indices)
            and all(ids == {"claude-haiku-5-5"} for ids in resolved.values()),
            "Mismatched resolved model",
        )
    return meta, runs


def breakdown(steps):
    raw = Counter()
    for step in steps:
        raw.update(step.get("tokens", {}))
    return {
        new: raw[new] + raw[old]
        for new, old in [
            ("input", "input_tokens"),
            ("output", "output_tokens"),
            ("cacheRead", "cache_read_input_tokens"),
            ("cacheWrite", "cache_creation_input_tokens"),
        ]
    }


def verify_alternatives(data, r, task):
    flags = {k: False for k in task["ids"]}
    body = None
    changed = []
    cursor = 0
    for i, sub in enumerate(r["submissions"]):
        steps = r["steps"][cursor : sub["step"]]
        cursor = sub["step"]
        records = [s["alternatives"] for s in steps if s.get("alternatives")]
        require(len(records) == 1, "Missing or duplicate implementation bindings")
        record = records[0]
        require(
            record["flags"] == flags and record["changed"] == changed,
            "Unreported behavior was selected",
        )
        prefix, _, implementation = data["files"][sub["file"]].partition("\n")
        expected = ", ".join(
            json.dumps(k) + ": " + str(flag) for k, flag in flags.items()
        )
        require(
            prefix == "INTENT_ALT = {" + expected + "}",
            "Source switches do not match the earned reply",
        )
        require(
            body is None or body == implementation,
            "Code changed outside the reported choices",
        )
        body = implementation
        require(
            record["bodyHash"]
            == "sha256:"
            + hashlib.sha256(json.dumps(body, ensure_ascii=False).encode()).hexdigest(),
            "Implementation digest mismatch",
        )
        require(
            [s.get("role") for s in steps if "measurement" in s]
            == (["worker"] if i == 0 else []),
            "Unexpected model work in alternatives policy",
        )
        require(
            bool(sum(breakdown(steps).values())) == (i == 0),
            "Expected only first worker metered",
        )
        changed = public_reply(sub["reply"])["errors"]
        for k in changed:
            flags[k] = not flags[k]


def project_run(data, r, task, arm, view):
    turns = []
    is_alt = r["agent"] == "realizing-intent-alternatives"
    if is_alt:
        verify_alternatives(data, r, task)
    audit = None
    if r["batch"] in ARCHIVES and arm == "team":
        audit = replay_context(data, r, view, ARCHIVES[r["batch"]])
    if arm == "direct":
        text = instruction(type("Public", (), dict(task=task, data=r)))
        require(text == r.get("instruction"), "Direct Claude instruction changed")
        saved = [s["promptSha256"] for s in r["steps"] if s.get("promptSha256")]
        if r["batch"] in ARCHIVES:
            require(saved == [digest(text)], "Direct Claude instruction hash differs")
        audit = dict(initialInstruction=True, hashMatched=saved == [digest(text)])
    details = []
    prior = None
    prev = 0
    for sub in r["submissions"]:
        steps = r["steps"][prev : sub["step"]]
        prev = sub["step"]
        roles = [
            dict(
                role=step["role"],
                client="claude",
                model=step.get("model") or r["model"],
                usage=step["measurement"],
                usd=step.get("usd"),
            )
            for step in steps
            if "measurement" in step
        ]
        special = next(
            (s["alternatives"] for s in steps if s.get("alternatives")), None
        )
        if arm == "team" and not is_alt:
            first = ["coordinator", "worker", "reviewer"]
            require(
                [x["role"] for x in roles]
                in ([["worker"]] if turns else [first, first + ["worker", "reviewer"]]),
                "Unexpected submitted role sequence",
            )
        if not roles and special:
            roles = [
                dict(
                    role="Apply disclosed flags",
                    client="local",
                    model="Deterministic",
                    usage={},
                    usd=0,
                )
            ]
        if not roles:
            roles = [
                dict(
                    role="direct" if arm == "direct" else "unattributed",
                    client="claude",
                    model=r["model"],
                    usage=breakdown(steps),
                    usd=None,
                )
            ]
        reply = public_reply(sub["reply"])
        turns.append(
            dict(
                roles=roles,
                reply=reply,
                source=data["files"][sub["file"]],
                alternatives=special,
            )
        )
        wrong = set(sub["wrong"])
        details.append(
            dict(
                sourceHash=sub["file"],
                alternatives=special,
                wrong=sorted(wrong),
                reply=reply,
                failure=sub["failure"],
                fixed=sorted(prior - wrong) if prior is not None else [],
                regressed=sorted(wrong - prior) if prior is not None else [],
                recommendations=[
                    s["recommendation"] for s in steps if s.get("recommendation")
                ],
                contextHashes=[s["contextHash"] for s in steps if s.get("contextHash")],
                promptHashes=[
                    s.get("promptHash") or s.get("promptSha256")
                    for s in steps
                    if s.get("promptHash") or s.get("promptSha256")
                ],
                usage=[
                    dict(role=role["role"], tokens=sum(role["usage"].values()))
                    for role in roles
                ],
            )
        )
        prior = wrong
    known = sum(sum(role["usage"].values()) for t in turns for role in t["roles"])
    incomplete = any(s.get("incomplete") for s in r["steps"]) or r["exit"] in (
        "crash",
        "timeout",
        "stopped",
    )
    require(
        sum(breakdown(r["steps"]).values()) == r["tokens"], "Wrong token accounting"
    )
    require(
        sum(len(x["regressed"]) for x in details) == r["regressions"],
        "Wrong regression count",
    )
    require(known <= r["tokens"], "Attribution double counted usage")
    name = "veil-" + task["resource"] + "-" + arm
    require(re.fullmatch(r"veil-[a-z]+-(team|direct)", name), "Unexpected resource")
    doc = call(
        dict(
            readOnly=True,
            arm="alternatives" if is_alt else arm,
            task=view,
            attempts=turns,
        ),
        30,
    )
    doc["name"] += " · " + arm
    if is_alt:
        doc["name"] = "veil · " + task["resource"] + " · alternatives"
        doc["description"] = (
            "One coding agent implemented alternate interpretations. A second submission, when made, changes only the disclosed flags. Review the recorded switches and the complete files."
        )
    # A failed final call can leave staged work after the last submitted
    # source. Keep that evidence separate from HTTP reviews and earned replies.
    tail = r["steps"][prev:]
    staged = [
        dict(
            role=s["role"],
            tokens=sum(s["measurement"].values()) if s["measurement"] else None,
            failed=s.get("failed", False),
        )
        for s in tail
        if "measurement" in s
    ]
    drafts = [
        {k: s["candidate"].get(k) for k in ["turn", "snapshot", "review"]}
        for s in tail
        if s.get("candidate")
    ]
    reason = None
    withheld = any(
        s["kind"] == "exit"
        and s["text"] == "Incomplete provider accounting. Submission withheld."
        for s in tail
    )
    if incomplete:
        reason = (
            "Incomplete provider accounting. Submission withheld."
            if withheld
            else "The client stopped. Metered usage may be incomplete."
        )
    if withheld:
        # Exploratory post-run check only. It cannot add a submitted file,
        # disclose another answer in the project, or change the grade.
        for draft, item in zip(
            drafts, [s["candidate"] for s in tail if s.get("candidate")]
        ):
            detected, error = grade(task, item["source"])
            draft["postHocPass"] = not error and detected == r["target"]
    if not turns:
        doc["description"] = "No source was submitted for review. " + (
            reason or "The attempt ended early."
        )
    seconds = (
        datetime.fromisoformat(r["ended"]) - datetime.fromisoformat(r["started"])
    ).total_seconds()
    require(seconds >= 0, "Invalid clock order")
    late_tokens = sum(
        sum(s["observed"].values()) for s in r["steps"] if s["kind"] == "late-usage"
    )
    result = dict(
        id=r["id"],
        tokens=r["tokens"],
        seconds=seconds,
        withheld=withheld,
        lateTokens=late_tokens,
        audit=audit,
        status=r["exit"],
        success=r["success"],
        model=r["model"],
        example=name,
        attempts=details,
        meter=breakdown(r["steps"]),
        incomplete=incomplete,
        unsubmitted=dict(calls=staged, drafts=drafts, reason=reason),
        overCap=r["credits"] > CAPS["credits"],
        regressions=r["regressions"],
        unattributedTokens=r["tokens"] - known,
        usd=r.get("usd"),
        fixes=sum(len(x["fixed"]) for x in details),
    )
    return name, doc, result


def paired(data, batch, indices, seed, policy="team"):
    meta, runs = validate_batch(data, batch, indices, seed, policy)
    agents = ALT_ARMS if policy == "alternatives" else ARMS
    rows = defaultdict(dict)
    docs = {}
    for r in runs:
        task = data["tasks"][r["task"]]
        arm = agents[r["agent"]]
        view = safe_task(type("Public", (), dict(task=task, data=r)))
        name, doc, result = project_run(data, r, task, arm, view)
        docs[name] = doc
        row = rows[task["resource"]]
        row.update(
            resource=task["resource"],
            index=task["index"],
            protocol=r["protocol"],
            choices=view["choices"],
        )
        row[arm] = result
    pairs = sorted(rows.values(), key=lambda row: row["index"])
    summary = dict(
        batch=meta["id"],
        policy=policy,
        created=meta["created"],
        versions=meta.get("settings", {}).get("versions"),
        pairs=pairs,
        caps=CAPS,
        tokenRate=RATE,
        seed=seed,
    )
    return summary, docs


def report(
    db,
    batch=PILOT,
    calibration=CALIBRATION,
    validation=None,
    indices=None,
    seed=42,
    alternatives=None,
):
    require(Path(db).is_file(), "Choose a recorded .sqlite3 database")
    store = Store(db)
    data = store.read()
    ids = {batch, calibration}
    if validation:
        ids.add(validation)
    if alternatives:
        ids.add(alternatives)
    require(
        {b["id"] for b in data["batches"]} == ids,
        "Use a database containing only the specified pilot and calibration batches",
    )
    count = verify(data, regrade=True)
    controls = validate_calibration(data, calibration)
    output, docs = paired(data, batch, indices or list(range(8)), seed)
    if validation:
        follow, extra = paired(data, validation, list(range(8, 16)), 42)
        require(docs.keys().isdisjoint(extra), "Samples would overwrite each other")
        docs.update(extra)
        output["validation"] = follow
    if alternatives:
        follow, extra = paired(
            data, alternatives, list(range(16, 24)), 42, "alternatives"
        )
        require(docs.keys().isdisjoint(extra), "Samples would overwrite each other")
        docs.update(extra)
        output["alternatives"] = follow
    output.update(verified=count, calibration=controls, calibrationBatch=calibration)
    if Path(db).resolve() == EVIDENCE.resolve():
        save_traces(data, TRACE_OUT, archive=True)
    # No files are written until every input, projection and paid total is checked.
    for name, doc in docs.items():
        (ROOT / "examples" / (name + ".json")).write_text(
            json.dumps(doc, indent=2, ensure_ascii=False) + "\n"
        )
    (ROOT / "eval/scores.json").write_text(
        json.dumps(output, indent=2, ensure_ascii=False) + "\n"
    )
    export(store, ROOT / "dist" / "veil-paired.html")
    print(
        "Independently regraded",
        count,
        "episodes and exported",
        len(docs),
        "paired traces",
    )
    return output


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--db", type=Path)
    p.add_argument("--batch", default=PILOT)
    p.add_argument("--calibration", default=CALIBRATION)
    p.add_argument("--validation")
    p.add_argument("--alternatives")
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--indices", default="0,1,2,3,4,5,6,7")
    opt = p.parse_args()
    if not opt.db and EVIDENCE.exists():
        opt.db = EVIDENCE
        opt.validation = opt.validation or VALIDATION
        opt.alternatives = opt.alternatives or ALTERNATIVES
    report(
        opt.db or DEFAULT,
        opt.batch,
        opt.calibration,
        opt.validation,
        [int(i) for i in opt.indices.split(",")],
        opt.seed,
        opt.alternatives,
    )
