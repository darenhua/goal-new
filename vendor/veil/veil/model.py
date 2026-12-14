"""Pure review and prediction functions. No agent, filesystem or service access."""

from itertools import product
from math import prod, isfinite
from graphlib import TopologicalSorter


def partition(protocol, ids):
    if protocol == "pass/fail":
        return []
    groups = protocol.split("|")
    if not all(groups) or sorted("".join(groups)) != sorted(ids):
        raise ValueError("Groups must partition the choice IDs exactly once")
    return groups


def reveal(protocol, ids, errors):
    for index, group in enumerate(partition(protocol, ids)):
        wrong = [k for k in group if k in errors]
        if wrong:
            return dict(confirmed=False, group=index + 1, errors=wrong)
    return dict(confirmed=not errors, group=None, errors=[])


def graph(ids, costs=None):
    nodes = [*ids, "handler", "endpoint"]
    return {
        "nodes": [{"id": x, "cost": (costs or {}).get(x, 1)} for x in nodes],
        "edges": [[k, "handler"] for k in ids] + [["handler", "endpoint"]],
        "invalidates": {k: [k] for k in ids},
    }


def validate_graph(dag, ids):
    nodes = {n["id"] for n in dag["nodes"]}
    if (
        len(nodes) != len(dag["nodes"])
        or set(dag["invalidates"]) != set(ids)
        or any(
            not n["id"] or not isfinite(n["cost"]) or n["cost"] < 0
            for n in dag["nodes"]
        )
    ):
        raise ValueError("Invalid nodes, costs or choice mapping")
    for parts in dag["invalidates"].values():
        if not parts or not set(parts) <= nodes:
            raise ValueError("Unknown or empty invalidation set")
    g = TopologicalSorter()
    for a, b in dag["edges"]:
        if a not in nodes or b not in nodes:
            raise ValueError("Unknown edge endpoint")
        g.add(b, a)
    g.prepare()


def rebuild(dag, changes=None):
    if changes is None:
        return sum(n["cost"] for n in dag["nodes"])
    touched = {x for k in changes for x in dag["invalidates"][k]}
    while True:
        old = len(touched)
        touched.update(b for a, b in dag["edges"] if a in touched)
        if len(touched) == old:
            return sum(n["cost"] for n in dag["nodes"] if n["id"] in touched)


def combinations(ids):
    for bits in product((0, 1), repeat=len(ids)):
        yield dict(zip(ids, bits))


def predict(dag, protocol, caps, priors, *, initial_cost=None):
    """Enumerate first errors independently of the episode runner."""
    ids = list(priors)
    validate_graph(dag, ids)
    groups = partition(protocol, ids)
    if not all(0 <= p <= 1 for p in priors.values()):
        raise ValueError("Invalid probability")
    prob, recoverable = 0, []
    for bits in combinations(ids):
        errors = {k for k in ids if bits[k]}
        repairs = [errors.intersection(group) for group in groups]
        cost = (rebuild(dag) if initial_cost is None else initial_cost) + sum(
            rebuild(dag, s) for s in repairs if s
        )
        checks = 1 + sum(bool(s) for s in repairs)
        if (
            (not errors or groups)
            and cost <= caps["credits"]
            and checks <= caps["reviews"]
        ):
            recoverable.append("".join(k for k in ids if bits[k]))
            prob += prod(1 - p if k in errors else p for k, p in priors.items())
    return {"success": prob, "p": priors, "affordable": recoverable}
