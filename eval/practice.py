"""One isolated HTTP practice review. Never opens the scored database."""

import json
import sys

from run_veil import public_reply
from veil.model import reveal
from veil.reviewer import grade
from veil.runner import make_target, protocol_for
from veil.store import sha
from veil.tasks import generate


def review(example, source):
    task = generate(example["index"], 3)
    if task["resource"] != example["resource"] or example["seed"] != 42:
        raise ValueError("Unknown practice task")
    target = make_target(task, example["seed"])
    protocol = protocol_for(task["ids"], "paired")
    built, error = grade(task, source)
    wrong = [k for k, v in built.items() if v != target[k]]
    reply = public_reply(reveal(protocol, task["ids"], wrong))
    return dict(
        protocol=protocol,
        resource=task["resource"],
        sourceHash=sha(source),
        reply=reply,
    )


if __name__ == "__main__":
    request = json.load(sys.stdin)
    print(json.dumps(review(request["exercise"], request["source"])))
