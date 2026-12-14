"""All rollups are derived from the committed episode log."""

from collections import defaultdict
from itertools import combinations
from math import sqrt
from statistics import fmean, correlation, StatisticsError
import json
from .model import predict, reveal, rebuild
from copy import deepcopy
from .store import ROOT, sha


def wilson(successes, n):
    z = 1.959963984540054
    if not n:
        return [0, 1]
    p = successes / n
    center = p + z * z / (2 * n)
    radius = z * sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return [
        max(0, (center - radius) / (1 + z * z / n)),
        min(1, (center + radius) / (1 + z * z / n)),
    ]


def summarize(runs):
    wins = sum(r["success"] for r in runs)
    first, samples, pairs = [], defaultdict(list), defaultdict(list)
    chances = 0
    for r in runs:
        if not r["submissions"]:
            continue
        subs = r["submissions"]
        chances += sum(len(r["target"]) - len(s["wrong"]) for s in subs[:-1])
        first.append(not subs[0]["wrong"])
        success = {k: int(k not in subs[0]["wrong"]) for k in r["target"]}
        for k, v in success.items():
            samples[k].append(v)
        for a, b in combinations(sorted(success), 2):
            pairs[a + b].append((success[a], success[b]))
    correlations = {}
    for key, pts in pairs.items():
        if len(pts) >= 3:
            try:
                correlations[key] = correlation(*zip(*pts))
            except StatisticsError:
                continue
    predicted = [r["prediction"]["success"] for r in runs if r.get("prediction")]
    n = len(runs)
    expected = fmean(predicted) if len(predicted) == n else None
    regressions = sum(r["regressions"] for r in runs)
    return dict(
        wins=wins,
        n=n,
        rate=wins / n,
        ci=wilson(wins, n),
        first=sum(first),
        credits=sum(r["credits"] for r in runs),
        reviews=sum(len(r["submissions"]) for r in runs),
        tokens=sum(r["tokens"] for r in runs),
        regressions=regressions,
        regressionRate=regressions / chances if chances else None,
        correlations=correlations,
        p={k: dict(rate=fmean(s), n=len(s)) for k, s in samples.items()},
        crashes=sum(r["exit"] == "crash" for r in runs),
        leaks=sum(r["leaks"] for r in runs),
        predicted=expected,
        gap=wins / n - expected if expected is not None else None,
    )


def held_out_prediction(run, rows, tasks):
    """Use only the other tasks in this cohort to estimate the cost of a node.

    Runtime telemetry measures complete builds. A common rate per affected
    component is an explicit modeling assumption, not independent attribution.
    """
    kset = set(run["target"])
    initial, repair, nodes = [], [], []
    samples = defaultdict(list)
    for other in rows:
        if (
            other["task"] == run["task"]
            or other["model"] != run["model"]
            or other["tokenRate"] != run["tokenRate"]
            or not other["submissions"]
            or len(other["target"]) != len(kset)
            or set(other["hints"].values()) != set(run["hints"].values())
        ):
            continue
        submissions = other["submissions"]
        steps = other["steps"]
        for k in kset.intersection(other["target"]):
            if run["hints"][k] == other["hints"][k]:
                samples[k].append(int(k not in submissions[0]["wrong"]))
        initial.append(
            sum(step.get("credits", 0) for step in steps[: submissions[0]["step"]])
        )
        for before, after in zip(submissions, submissions[1:]):
            changed = before["reply"]["errors"]
            if changed:
                nodes.append(rebuild(tasks[other["task"]]["dag"], changed))
                repair.append(
                    sum(
                        s.get("credits", 0)
                        for s in steps[before["step"] : after["step"]]
                    )
                )
    if not repair or not sum(nodes) or set(samples) != kset:
        return None
    rate = sum(repair) / sum(nodes)
    graph = deepcopy(tasks[run["task"]]["dag"])
    for node in graph["nodes"]:
        node["cost"] *= rate
    pred = predict(
        graph,
        run["protocol"],
        run["caps"],
        {k: fmean(samples[k]) for k in run["target"]},
        initial_cost=fmean(initial),
    )
    pred.update(
        basis="other tasks in this run set",
        initialCredits=fmean(initial),
        creditsPerNode=rate,
        builds=len(initial),
        repairs=len(repair),
        samples={k: len(s) for k, s in samples.items()},
    )
    return pred


def score(data):
    by_batch = defaultdict(list)
    for r in data["runs"]:
        by_batch[r["batch"]].append(r)
    for batch in data["batches"]:
        rows = by_batch[batch["id"]]
        agents, points = defaultdict(list), defaultdict(list)
        for r in rows:
            if batch["kind"] == "live" and r["meter"] == "tokens":
                r["prediction"] = held_out_prediction(r, rows, data["tasks"])
            agents[r["agent"]].append(r)
            points[r["agent"], r["task"], r["protocol"]].append(r)
        batch["scores"] = {key: summarize(rs) for key, rs in agents.items()}
        batch["points"] = []
        for (a, t, p), rs in points.items():
            summary = summarize(rs)
            point = dict(
                agent=a,
                task=t,
                protocol=p,
                observed=summary["rate"],
                n=len(rs),
                predicted=summary["predicted"],
                p=summary["p"],
                empirical=None,
            )
            if rs[0]["meter"] == "graph" and set(summary["p"]) == set(rs[0]["target"]):
                caps = rs[0]["caps"].copy()
                caps["credits"] -= 3 if a == "best-of-3" else 0
                point["empirical"] = predict(
                    data["tasks"][t]["dag"],
                    p,
                    caps,
                    {k: v["rate"] for k, v in summary["p"].items()},
                )["success"]
            batch["points"].append(point)
    data["format"] = "veil-1"
    return data


def verify(data, regrade=False):
    evidence = {}
    if regrade:
        from concurrent.futures import ThreadPoolExecutor
        from .reviewer import grade

        keys = {(r["task"], s["file"]) for r in data["runs"] for s in r["submissions"]}

        def rerun(item):
            t, f = item
            return item, grade(data["tasks"][t], data["files"][f])

        with ThreadPoolExecutor(4) as pool:
            evidence = dict(pool.map(rerun, keys))
    ids = set()
    for r in data["runs"]:
        assert r["id"] not in ids and r["task"] in data["tasks"]
        ids.add(r["id"])
        assert r["exit"] and r["success"] == (r["exit"] == "confirmed")
        assert (
            abs(r["credits"] - sum(step.get("credits", 0) for step in r["steps"]))
            < 0.00001
        )
        assert r["tokens"] == sum(
            sum(step.get("tokens", {}).values()) for step in r["steps"]
        )
        assert len(r["submissions"]) <= r["caps"]["reviews"]
        for sub in r["submissions"]:
            assert sha(data["files"][sub["file"]]) == sub["file"]
            assert r["steps"][sub["step"]]["file"] == sub["file"]
            assert set(sub["wrong"]) == {
                k for k, v in r["target"].items() if sub["built"][k] != v
            }
            assert sub["reply"] == reveal(
                r["protocol"], data["tasks"][r["task"]]["ids"], sub["wrong"]
            )
            if regrade:
                assert evidence[r["task"], sub["file"]] == (
                    sub["built"],
                    sub["failure"],
                ), r["id"]
        if r["success"]:
            assert (
                r["credits"] <= r["caps"]["credits"]
                and not r["submissions"][-1]["wrong"]
            )
    return len(ids)


def export(store, dest, batch=None):
    data = score(store.read(batch))
    verify(data)
    if batch is None:
        # Diagnostic preflights stay in SQLite, outside the published scores.
        data["batches"] = [b for b in data["batches"] if b["kind"] != "diagnostic"]
        keep = {b["id"] for b in data["batches"]}
        data["runs"] = [r for r in data["runs"] if r["batch"] in keep]
        used = {s["file"] for r in data["runs"] for s in r["submissions"]}
        data["files"] = {k: v for k, v in data["files"].items() if k in used}
        from .catalog import catalog

        data["catalog"] = catalog()
    content = json.dumps(data, separators=(",", ":"), ensure_ascii=False)
    if dest.suffix == ".html":
        folder = ROOT / "viewer" / "dist"
        html = (folder / "index.html").read_text()
        html = html.replace(
            '<link rel="stylesheet" href="style.css">',
            "<style>" + (folder / "style.css").read_text() + "</style>",
        )
        content = html.replace(
            '<script src="app.js"></script>',
            "<script>window.VEIL="
            + content.replace("<", "\\u003c")
            + ";</script><script>"
            + (folder / "app.js").read_text()
            + "</script>",
        )
    dest.parent.mkdir(exist_ok=True, parents=True)
    dest.write_text(content)
    return len(data["runs"])
