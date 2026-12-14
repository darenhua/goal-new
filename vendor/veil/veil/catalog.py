"""Freeze the observed outcomes of the 64 reference services for browser reruns."""

from .tasks import generate, reference
from .model import combinations
from .store import sha
from .runner import make_target
from .reviewer import grade
from concurrent.futures import ThreadPoolExecutor


def catalog():
    def freeze(index):
        task = generate(index, 3)
        states = {}
        for bits in combinations(task["ids"]):
            code = reference(task["resource"], bits)
            actual, failure = grade(task, code)
            if failure or actual != bits:
                raise ValueError(f"Validation failed for {task['id']}")
            states["".join(map(str, bits.values()))] = dict(
                file=sha(code), source=code, built=actual
            )
        # Pack each three-bit target as a single octal digit, indexed by seed.
        schedule = "".join(
            str(int("".join(map(str, make_target(task, seed).values())), 2))
            for seed in range(1, 4097)
        )
        return dict(task=task, states=states, schedule=schedule)

    with ThreadPoolExecutor(4) as pool:
        return list(pool.map(freeze, range(8)))
