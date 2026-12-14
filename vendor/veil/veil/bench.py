"""Generate matched, reproducible comparisons and the exhaustive calibration fixture."""

from concurrent.futures import ThreadPoolExecutor
from .reviewer import validate
from .tasks import generate, RESOURCES
from .runner import execute, protocol_for
from .model import combinations, partition
from .claude import claude


def check_bank(store, tasks, audit=None, force=False):
    def check(t):
        result = None if force or audit else store.checked(t)
        if not result:
            result = validate(t, audit)
            store.validation(result)
        return result

    with ThreadPoolExecutor(4) as workers:
        return list(workers.map(check, tasks))


def calibrate(store):
    t = generate()
    assert check_bank(store, [t])[0]["automated"]
    batch = store.start(
        "Eight starting states",
        kind="calibration",
        note="All 8 initial error sets · 3 review protocols",
    )
    for p, num in [("A|B|C", 4), ("AB|C", 5), ("ABC", 7)]:
        for i, bits in enumerate(combinations("ABC")):
            run = execute(
                store,
                t,
                batch,
                "synthetic",
                i,
                initial=bits,
                target=dict.fromkeys("ABC", 0),
                mode=p,
            )
            errors = "".join(k for k, bit in bits.items() if bit)
            assert run["success"] == (errors in run["prediction"]["affordable"])
            assert run["prediction"]["success"] == num / 8
    return batch


def suite(
    store,
    agents=("convention",),
    count=8,
    n=3,
    seed=42,
    repeats=1,
    mode="paired",
    hint="none",
    reviews=2,
    credits=None,
    seconds=90,
    model="haiku",
    token_rate=10000,
    name=None,
    research=False,
):
    from math import isfinite

    if (credits is not None and (not isfinite(credits) or credits <= 0)) or min(
        seconds, token_rate, reviews
    ) <= 0:
        raise ValueError("Caps and token rate must be positive finite values")
    if not 1 <= count <= len(RESOURCES) or repeats < 1:
        raise ValueError("Invalid count or repeats")
    if not agents or not set(agents) <= {
        "convention",
        "sampled",
        "best-of-3",
        "claude-code",
    }:
        raise ValueError("Unknown agent")
    live = "claude-code" in agents
    if live and len(agents) != 1:
        raise ValueError("Token-metered agents require a separate cohort")
    if credits is None:
        credits = 6 if live else 9
    tasks = [generate(i, n) for i in range(count)]
    for t in tasks:
        partition(protocol_for(t["ids"], mode), t["ids"])
    checks = check_bank(store, tasks)
    if not all(c["researchReady" if research else "automated"] for c in checks):
        raise ValueError("Validation failed or missing required human audit")
    kind = "live" if live else "baseline"
    label = (
        name
        or ("Claude Code" if live else "Local benchmark")
        + f" · {count} tasks · seed {seed}"
    )
    batch = store.start(
        label,
        kind=kind,
        note=f"{count} tasks · {mode} · {hint} hints",
        planned=count * len(agents) * repeats,
    )

    def one(args):
        t, agent, i = args
        return execute(
            store,
            t,
            batch,
            agent,
            seed + i,
            mode=mode,
            hint=hint,
            reviews=reviews,
            credits=credits,
            seconds=seconds,
            model=model if live else agent,
            meter="tokens" if live else "graph",
            token_rate=token_rate,
            adapter=claude if live else None,
        )

    jobs = [(t, a, i) for t in tasks for i in range(repeats) for a in agents]
    if live:
        for job in jobs:
            r = one(job)
            if r["exit"] == "crash" and not r["submissions"]:
                break
    else:
        with ThreadPoolExecutor(4) as workers:
            list(workers.map(one, jobs))
    return batch
