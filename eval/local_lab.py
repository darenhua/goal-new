"""Read-only projections for the local evaluation shelf.

Runs execute through run_veil.py in a fresh private directory. The catalog is
safe to show before dispatch. Project lessons are generated only after grading.
"""

import json
import sys
from collections import defaultdict
from pathlib import Path

from run_veil import CAPS, RATE, Store, generate, public_reply
from veil.report import verify
from veil.runner import make_target, protocol_for
from veil.tasks import RESOURCES
from viewer import export


def public_task(task):
    return dict(
        resource=task["resource"],
        choices=[dict(id=c["id"], label=c["label"]) for c in task["choices"]],
        prompt=task["prompt"] + "\n\n" + task["contract"],
        caps=CAPS,
        protocol=protocol_for(task["ids"], "paired"),
        rate=RATE,
    )


def catalog():
    return [dict(index=i, **public_task(generate(i, 3))) for i in range(len(RESOURCES))]


def read_lesson(r, data, task):
    from report import project_run

    # "team" names the experimental side of a pair. project_run derives the
    # actual policy from r["agent"] and preserves every alternatives record.
    arm = "direct" if r["agent"] == "claude-code" else "team"
    _, doc, _ = project_run(data, r, task, arm, public_task(task))
    doc["name"] = "Local · " + doc["name"]
    return doc


def collect(directory):
    folder = Path(directory)
    path = folder / "episodes.sqlite3"
    if not path.is_file():
        raise ValueError("No committed episodes")
    store = Store(path)
    data = store.read()
    if len(data["batches"]) != 1 or not data["runs"]:
        raise ValueError("Expected one local batch containing episodes")
    verify(data, regrade=True)
    batch = data["batches"][0]
    rows, lessons = [], {}
    grouped = defaultdict(list)
    synthetic = batch["kind"] == "calibration"
    seen = set()
    for r in data["runs"]:
        task = data["tasks"][r["task"]]
        if (
            r["batch"] != batch["id"]
            or r["leaks"]
            or r["success"] != (r["exit"] == "confirmed")
        ):
            raise ValueError("Invalid episode")
        if generate(task["index"], 3) != task:
            raise ValueError("Task definition changed")
        if synthetic:
            group = r["protocol"]
            if r["agent"] != "synthetic" or r["meter"] != "graph":
                raise ValueError("Unexpected control")
        else:
            group = r["agent"]
            settings = batch["settings"]
            allowed = {
                "realizing-intent"
                if settings["policy"] == "team"
                else "realizing-intent-alternatives"
            }
            if settings["paired"]:
                allowed.add("claude-code")
            if not (
                group in allowed
                and r["meter"] == "tokens"
                and r["tokenRate"] == RATE
                and r["caps"] == CAPS
                and r["target"] == make_target(task, 42)
                and r["seed"] == 42
                and r["protocol"] == protocol_for(task["ids"], "paired")
                and set(r["hints"].values()) == {"none"}
                and settings["indices"] == [task["index"]]
            ):
                raise ValueError("Mismatched local conditions")
            if r["submissions"]:
                try:
                    lessons[r["id"]] = read_lesson(r, data, task)
                except (ValueError, RuntimeError):
                    # A partial role sequence can still have a regraded HTTP
                    # submission. Never infer a missing turn or a product trace.
                    lessons[r["id"]] = None
        key = (group, r["seed"])
        if key in seen:
            raise ValueError("Repeated episode")
        seen.add(key)
        grouped[group].append(r)
        rows.append(
            dict(
                id=r["id"],
                resource=task["resource"],
                agent=r["agent"],
                protocol=r["protocol"],
                success=r["success"],
                exit=r["exit"],
                tokens=r["tokens"],
                credits=r["credits"],
                incomplete=not synthetic
                and (
                    any(step.get("incomplete") for step in r["steps"])
                    or r["exit"] in ("crash", "timeout", "stopped")
                ),
                submissions=[
                    dict(
                        source=data["files"][s["file"]],
                        file=s["file"],
                        reply=public_reply(s["reply"]),
                        wrong=s["wrong"],
                        failure=s.get("failure"),
                    )
                    for s in r["submissions"]
                ],
            )
        )
    expected = 24 if synthetic else batch["planned"]
    if synthetic and len(rows) == expected:
        from report import validate_calibration

        validate_calibration(data, batch["id"])
    groups = [
        dict(
            name=k,
            wins=sum(r["success"] for r in rr),
            count=len(rr),
            noSubmission=sum(not r["submissions"] for r in rr),
        )
        for k, rr in sorted(grouped.items())
    ]
    summary = dict(
        batch=batch["id"],
        kind=batch["kind"],
        expected=expected,
        groups=groups,
        episodes=len(rows),
        noSubmission=sum(g["noSubmission"] for g in groups),
        incomplete=sum(r["incomplete"] for r in rows),
    )
    export(store, folder / "viewer.html")
    (folder / "details.json").write_text(
        json.dumps(dict(**summary, rows=rows, lessons=lessons))
    )
    return summary


if __name__ == "__main__":
    if sys.argv[1:] == ["catalog"]:
        print(json.dumps(catalog()))
    elif sys.argv[1:] == ["collect"]:
        print(json.dumps(collect(Path.cwd())))
    else:
        raise SystemExit("Use catalog or collect")
