"""Reproduce synthetic calibration or explicitly run bounded local model trials.

The grader is a read-only dependency. Its database is owned by this project.
"""

import argparse
import hashlib
import json
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VEIL = Path(os.environ.get("VEIL_DIR", str(ROOT / "vendor" / "veil")))
sys.path.insert(0, str(VEIL))
from veil.bench import calibrate, check_bank
from veil.claude import claude, instruction
from veil.report import verify
from veil.runner import execute
from veil.store import Store
from veil.tasks import generate

DEFAULT = ROOT / ".local/paired.sqlite3"
LABEL = "Realizing Intent · ordered HTTP"
CAPS = {"credits": 6, "reviews": 2, "seconds": 90}
RATE = 10000


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


def versions():
    files = []
    for d, pattern in [
        ("agents", "*.mjs"),
        ("lib", "*.mjs"),
        ("tools", "author.mjs"),
        ("eval", "run_veil.py"),
        ("eval", "episode.mjs"),
    ]:
        files.extend(sorted((ROOT / d).glob(pattern)))
    code = {str(f.relative_to(ROOT)): digest(f.read_text()) for f in files}
    grader = {
        f.name: digest(f.read_text()) for f in sorted((VEIL / "veil").glob("*.py"))
    }
    return dict(
        controller=digest(json.dumps(code, sort_keys=True)),
        grader=digest(json.dumps(grader, sort_keys=True)),
        node=subprocess.check_output(["node", "--version"], text=True).strip(),
        claude=subprocess.check_output(["claude", "--version"], text=True).strip(),
    )


def interrupted(stderr, why):
    lines = (
        stderr.decode(errors="replace") if isinstance(stderr, bytes) else stderr or ""
    )
    for line in reversed(lines.splitlines()):
        try:
            row = json.loads(line)
            if "roles" in row:
                row["usage"]["incomplete"] = True
                return dict(row, status="interrupted", error=why, source=None)
        except (ValueError, TypeError):
            continue
    return dict(
        status="interrupted",
        error=why,
        source=None,
        roles=[],
        usage=dict(incomplete=True),
    )


def call(data, timeout):
    try:
        res = subprocess.run(
            ["node", str(ROOT / "eval/episode.mjs")],
            input=json.dumps(data),
            text=True,
            capture_output=True,
            timeout=timeout,
        )
    except subprocess.TimeoutExpired as error:
        if data.get("readOnly") or data.get("audit"):
            raise
        return interrupted(error.stderr, "Controller timeout")
    if res.returncode:
        if data.get("readOnly") or data.get("audit"):
            raise RuntimeError(res.stderr[-580:])
        return interrupted(res.stderr, "Controller interrupted")
    return json.loads(res.stdout)


def public_reply(reply):
    return {k: reply[k] for k in ("confirmed", "group", "errors")}


def safe_task(session):
    return dict(
        resource=session.task["resource"],
        choices=[
            {k: row[k] for k in ("id", "label")} for row in session.task["choices"]
        ],
        prompt=session.data["prompt"],
        caps={k: session.data["caps"][k] for k in CAPS},
        protocol=session.data["protocol"],
        rate=session.data["tokenRate"],
    )


def charge_turn(session, turn):
    roles = turn["roles"]
    totals = {
        k: sum(x.get("usage", {}).get(k, 0) for x in roles)
        for k in ("input", "output", "cacheRead", "cacheWrite")
    }
    partial = turn.get("usage", {}).get("incomplete", False) or any(
        not x.get("usage") for x in roles
    )
    if roles:
        session.data["model"] = roles[0]["model"]
        if (
            all(x.get("usd") is not None for x in roles)
            and session.data.get("usd", 0) is not None
        ):
            session.data["usd"] = session.data.get("usd", 0) + sum(
                x["usd"] for x in roles
            )
        else:
            session.data["usd"] = None
    if session.active() and sum(totals.values()):
        session.usage(totals, "Agent turns · " + ", ".join(x["role"] for x in roles))
    elif sum(totals.values()):
        # The grader cannot debit a closed episode. Keep the observation separate.
        session.event("late-usage", "Usage after deadline", observed=totals)
        partial = True
    session.event(
        "meter",
        "Usage incomplete" if partial else "Provider usage recorded",
        incomplete=partial,
        reserved=turn.get("usage", {}).get("reservedUSD"),
        contextHash=turn.get("contextHash"),
    )
    for role in roles:
        count = sum(role.get("usage", {}).values()) if role.get("usage") else None
        session.event(
            "message",
            role["role"]
            + " · "
            + (str(count) + " tokens" if count is not None else "unknown usage"),
            role=role["role"],
            measurement=role.get("usage", {}),
            recommendation=role.get("recommendation"),
            promptHash=role.get("promptHash"),
            failed=role.get("failed"),
            model=role["model"],
            usd=role.get("usd"),
        )
    for item in turn.get("candidates", []):
        session.event(
            "candidate", "Proposed worker turn " + str(item["turn"]), candidate=item
        )
    if partial:
        session.stop("crash", "Incomplete provider accounting. Submission withheld.")
    return not partial


def assisted(session, policy="team"):
    task = safe_task(session)
    attempts = []
    session.data["instruction"] = (
        "One worker writes two interpretations per disclosed label. Change only flags reported by the first failing group."
        if policy == "alternatives"
        else (
            "Scoped coordinator, worker and reviewer. Each disclosed mismatch refines one investigation. No programmatic product acceptance."
        )
    )
    while session.active():
        left = int(session.deadline - time.monotonic()) - 1
        available = int(session.budget()["credits"] * task["rate"])
        if left < 5 or available < 1:
            session.stop(
                "timeout" if left < 5 else "credits",
                "Insufficient allowance for a bounded turn",
            )
            break
        turn = call(
            dict(
                task=task,
                attempts=attempts,
                seconds=left,
                remainingTokens=available,
                policy=policy,
            ),
            left + 5,
        )
        if not charge_turn(session, turn) or not session.active():
            break
        if not turn["source"]:
            session.stop("crash", turn.get("error") or "No candidate")
            break
        source = turn["source"]
        if policy == "alternatives":
            record = turn["alternatives"]
            if attempts:
                assert (
                    not turn["roles"]
                    and record["changed"] == attempts[-1]["reply"]["errors"]
                )
                assert (
                    source.partition("\n")[2]
                    == attempts[-1]["source"].partition("\n")[2]
                )
            session.event(
                "tool",
                "Apply disclosed flags"
                if attempts
                else "One model-written service with two readings per choice",
                alternatives=record,
            )
        reply = session.submit(source)
        if reply.get("closed"):
            break
        public = public_reply(reply)
        attempts.append(
            dict(
                source=source,
                reply=public,
                roles=[
                    {k: r[k] for k in ("role", "model", "client", "usage", "usd")}
                    for r in turn["roles"]
                ],
            )
        )
        if public["confirmed"]:
            break


def direct(session):
    session.event(
        "prompt-hash", "Direct Claude prompt", promptSha256=digest(instruction(session))
    )
    return claude(session)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", default=str(DEFAULT))
    parser.add_argument(
        "--viewer",
        type=Path,
        help="Export a standalone viewer for this database after verification",
    )
    parser.add_argument(
        "--live",
        action="store_true",
        help="Explicitly allow local Claude account usage",
    )
    parser.add_argument(
        "--paired",
        action="store_true",
        help="Spend additional usage for matched direct runs",
    )
    parser.add_argument("--indices", default="0")
    parser.add_argument("--policy", choices=["team", "alternatives"], default="team")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--calibrate", action="store_true")
    parser.add_argument(
        "--resume",
        help="Continue an interrupted batch by ID without repeating committed episodes",
    )
    opt = parser.parse_args()
    store = Store(opt.db)
    if opt.calibrate:
        print("Calibration", calibrate(store), flush=True)
    if opt.live:
        indices = [int(i) for i in opt.indices.split(",")]
        if len(set(indices)) != len(indices) or min(indices) < 0:
            parser.error("Supply distinct nonnegative task indices")
        tasks = [generate(i, 3) for i in indices]
        if not all(row["automated"] for row in check_bank(store, tasks)):
            raise RuntimeError("Task validation failed")
        frozen = dict(
            versions=versions(),
            indices=indices,
            seed=opt.seed,
            paired=opt.paired,
            policy=opt.policy,
            caps=CAPS,
            rate=RATE,
        )
        batch = opt.resume or store.start(
            LABEL,
            kind="live",
            note="No hints · 3 decisions · 2 reviews · 60k tokens · 90 seconds",
            planned=len(tasks) * (1 + int(opt.paired)),
            settings=frozen,
        )
        prior = store.read(batch)
        if not prior["batches"] or prior["batches"][0].get("settings") != frozen:
            raise ValueError(
                "Resume the exact batch with its original controller, clients, tasks and caps."
            )
        finished = {(r["task"], r["agent"], r["seed"]) for r in prior["runs"]}
        print("Batch", batch, flush=True)
        for task in tasks:
            arms = [
                (
                    "realizing-intent-alternatives"
                    if opt.policy == "alternatives"
                    else "realizing-intent",
                    lambda ep: assisted(ep, opt.policy),
                )
            ]
            if opt.paired:
                arms.append(("claude-code", direct))
                if task["index"] % 2:
                    arms.reverse()
            for name, adapter in arms:
                if (task["hash"], name, opt.seed) in finished:
                    continue
                if versions() != frozen["versions"]:
                    raise RuntimeError(
                        "Controller or client versions changed during the batch"
                    )
                r = execute(
                    store,
                    task,
                    batch,
                    name,
                    opt.seed,
                    mode="paired",
                    **CAPS,
                    hint="none",
                    model="haiku",
                    meter="tokens",
                    token_rate=RATE,
                    adapter=adapter,
                )
                print(
                    task["resource"],
                    name,
                    r["exit"],
                    len(r["submissions"]),
                    r["tokens"],
                    r["steps"][-1]["text"][:180],
                    flush=True,
                )
                if r["exit"] == "crash" and not r["submissions"]:
                    raise RuntimeError("Stopped after a failed client call")
    print(verify(store.read(), regrade=True))
    if opt.viewer:
        from viewer import export

        if (
            opt.viewer.suffix != ".html"
            or opt.viewer.resolve() == Path(opt.db).resolve()
        ):
            parser.error("Choose a separate .html for the viewer")
        export(store, opt.viewer)
        print("Saved", opt.viewer)


if __name__ == "__main__":
    main()
