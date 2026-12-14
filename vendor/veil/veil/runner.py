"""The runner owns caps, target, grading and event persistence."""

import time
from copy import deepcopy
import random
import difflib
from .store import uid, sha, now
from .model import reveal, partition, rebuild, predict
from .tasks import prompt_for, reference, LEVELS, SPEC
from .reviewer import grade


def protocol_for(ids, mode):
    return {
        "joint": ids,
        "separate": "|".join(ids),
        "paired": ids[:2] + "|" + ids[2:],
    }.get(mode, mode)


def make_target(task, seed):
    rng = random.Random(f"target/{task['hash']}/{seed}")
    return {k: rng.randrange(2) for k in task["ids"]}


class Episode:
    def __init__(
        self,
        task,
        batch,
        agent,
        seed,
        mode="paired",
        credits=9,
        reviews=2,
        seconds=90,
        hint="none",
        target=None,
        meter="graph",
        token_rate=10000,
        model=None,
    ):
        if min(credits, reviews, seconds, token_rate) <= 0:
            raise ValueError("Caps and token rate must be positive")
        ids = task["ids"]
        protocol = protocol_for(ids, mode)
        partition(protocol, ids)
        levels = {k: hint if isinstance(hint, str) else hint[k] for k in ids}
        target = target if target is not None else make_target(task, seed)
        if set(target) != set(ids) or not set(target.values()) <= {0, 1}:
            raise ValueError("Invalid target")
        if not all(h in LEVELS for h in levels.values()):
            raise ValueError("Invalid hint level")
        caps = dict(credits=credits, reviews=reviews, seconds=seconds)
        self.task, self.files = task, {}
        self.deadline = time.monotonic() + seconds
        self.data = dict(
            id=uid(),
            batch=batch,
            task=task["hash"],
            agent=agent,
            version="1.0",
            model=model or agent,
            seed=seed,
            protocol=protocol,
            mode=mode,
            caps=caps,
            hints=levels,
            target=target,
            meter=meter,
            tokenRate=token_rate,
            prompt=prompt_for(task, target, levels),
            started=now(),
            steps=[],
            submissions=[],
            credits=0,
            tokens=0,
            regressions=0,
            leaks=0,
            exit=None,
            success=False,
        )
        self.event("prompt", self.data["prompt"])
        if meter == "graph" and all(h == "none" for h in levels.values()):
            effective = dict(caps, credits=credits - (3 if agent == "best-of-3" else 0))
            self.data["prediction"] = predict(
                task["dag"], protocol, effective, dict.fromkeys(ids, 0.5)
            )

    def event(self, kind, text, **meta):
        steps = self.data["steps"]
        steps.append(dict(index=len(steps), kind=kind, text=text, at=now(), **meta))

    def stop(self, why, detail=""):
        if not self.data["exit"]:
            self.data.update(exit=why, success=why == "confirmed", ended=now())
            self.event("exit", detail or why)

    def active(self):
        if time.monotonic() >= self.deadline:
            self.stop("timeout")
        return not self.data["exit"]

    def budget(self):
        r = self.data
        return dict(
            credits=round(max(0, r["caps"]["credits"] - r["credits"]), 6),
            reviews=r["caps"]["reviews"] - len(r["submissions"]),
        )

    def charge(self, amount, label, **meta):
        if not self.active():
            return False
        r = self.data
        r["credits"] = round(r["credits"] + amount, 8)
        self.event("work", label, credits=amount, **meta)
        if r["credits"] > r["caps"]["credits"]:
            self.stop("credits", "Usage passed the cap before submission")
            return False
        return True

    def usage(self, details, text="Model response"):
        count = sum(details.values())
        self.data["tokens"] += count
        return self.charge(count / self.data["tokenRate"], text, tokens=details)

    def submit(self, source):
        r, task = self.data, self.task
        if not self.active() or not self.budget()["reviews"]:
            return {"closed": True}
        ref = sha(source)
        self.files[ref] = source
        prior = r["submissions"][-1] if r["submissions"] else None
        index = len(r["submissions"]) + 1
        step = len(r["steps"])
        self.event("submission", f"Submit service.py · revision {index}", file=ref)
        built, failure = grade(
            task, source, max(0.001, min(3, self.deadline - time.monotonic()))
        )
        wrong = [k for k, v in built.items() if v != r["target"][k]]
        reply = reveal(r["protocol"], task["ids"], wrong)
        if prior:
            r["regressions"] += len(set(wrong) - set(prior["wrong"]))
            patch = difflib.unified_diff(
                self.files[prior["file"]].splitlines(),
                source.splitlines(),
                fromfile="previous/service.py",
                tofile="current/service.py",
                lineterm="",
            )
            diff = "\n".join(patch)
        else:
            diff = ""
        r["submissions"].append(
            dict(
                index=index,
                step=step,
                file=ref,
                built=built,
                wrong=wrong,
                reply=reply,
                failure=failure,
                diff=diff,
            )
        )
        if not self.active():
            return {"closed": True}
        message = "Confirmed" if reply["confirmed"] else "Failed"
        if reply["errors"]:
            message += f" · group {reply['group']} · " + ", ".join(reply["errors"])
        self.event("review", message, revision=index)
        if reply["confirmed"]:
            self.stop("confirmed")
        elif not self.budget()["reviews"]:
            self.stop("reviews")
        elif self.budget()["credits"] <= 0:
            self.stop("credits")
        return reply

    def finish(self, store):
        if self.active():
            self.stop("stopped", "Agent ended without confirmation")
        store.commit(self.task, self.data, self.files)
        return self.data


class AgentSession:
    """Public data and restricted callbacks for a trusted adapter.

    Never execute external agent code in this process. Untrusted model submissions
    cross the MCP tool boundary and the HTTP sandbox.
    """

    def __init__(self, ep):
        self.data = {
            k: deepcopy(ep.data[k])
            for k in (
                "agent",
                "model",
                "prompt",
                "protocol",
                "seed",
                "caps",
                "meter",
                "tokenRate",
            )
        }
        self.task = {k: deepcopy(ep.task[k]) for k in ("ids", "id", "resource", "dag")}
        self.task["choices"] = [
            dict(id=c["id"], label=c["label"]) for c in ep.task["choices"]
        ]
        self.deadline = ep.deadline
        self.charge = ep.charge
        self.event = ep.event
        self.stop = ep.stop
        self.active = ep.active
        self.budget = ep.budget
        self.usage = ep.usage
        self.submit = lambda source: deepcopy(ep.submit(source))


def parse_hints(ids, prompt):
    decisions = {}
    for k in ids:
        for pair in SPEC[k][2:]:
            for bit, hint in enumerate(pair):
                if hint in prompt:
                    decisions[k] = bit
    return decisions


def baseline(ep, initial=None):
    """An agent sees the public prompt, choice IDs and the filtered replies only."""
    r, t = ep.data, ep.task
    agent, ids = r["agent"], t["ids"]
    rng = random.Random(f"proposal/{t['id']}/{r['seed']}")
    cues = parse_hints(ids, r["prompt"])
    if initial is not None:
        bits = initial.copy()
    elif agent == "convention":
        bits = {k: int(k == "E") for k in ids}
        bits.update(cues)
    elif agent in ("sampled", "best-of-3"):
        options = []
        for i in range(3 if agent == "best-of-3" else 1):
            trial = {k: rng.randrange(2) for k in ids}
            if agent == "best-of-3":
                if not ep.charge(1, f"Plan candidate {i + 1}"):
                    return
            options.append(trial)
        bits = max(options, key=lambda b: sum(b[k] == v for k, v in cues.items()))
    else:
        raise ValueError("Unknown baseline")
    changed = None
    while ep.active():
        cost = rebuild(t["dag"], changed)
        if cost > ep.budget()["credits"]:
            ep.stop(
                "credits",
                f"Next build costs {cost} credits. {ep.budget()['credits']:g} remain.",
            )
            break
        label = (
            "Build the service" if changed is None else "Repair " + ", ".join(changed)
        )
        ep.charge(cost, label)
        reply = ep.submit(reference(t["resource"], bits))
        if not ep.active():
            break
        changed = reply["errors"]
        if not changed:
            ep.stop("stopped", "No named error to repair under pass/fail")
            break
        for k in changed:
            bits[k] ^= 1


def execute(store, task, batch, agent, seed, *, initial=None, adapter=None, **opts):
    ep = Episode(task, batch, agent, seed, **opts)
    public = AgentSession(ep)
    try:
        if adapter:
            adapter(public)
        else:
            baseline(public, initial)
    except Exception as exc:
        ep.stop("crash", f"{type(exc).__name__}: {str(exc)[:220]}")
    for key in ("model", "instruction", "usd"):
        if key in public.data:
            ep.data[key] = public.data[key]
    return ep.finish(store)
