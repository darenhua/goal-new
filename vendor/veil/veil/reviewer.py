"""Run submitted code without grader files, host mounts or external networking."""

import json
import shutil
import subprocess
import tempfile
from pathlib import Path
from .tasks import reference, SPEC, digest
from .model import combinations, validate_graph

BOX = Path(__file__).with_name("http_box.py")
MAX_SOURCE = 24000


def probes(resource):
    root = "/" + resource
    return [
        ("POST", root, dict(name="Zebra", count=4)),
        ("POST", root, dict(name="Alpine", count=2)),
        ("POST", root, dict(name="Mango", count=7)),
        ("GET", root, {}),
        ("GET", root + "?q=Zeb", {}),
        ("GET", root + "?q=zeb", {}),
        ("PATCH", root + "/1", dict(name="Kite")),
        ("GET", root + "/1", {}),
        ("DELETE", root + "/901", {}),
        ("DELETE", root + "/2", {}),
        ("GET", root + "/2", {}),
        ("GET", root, {}),
    ]


def request_all(source, calls, timeout=3):
    if not shutil.which("bwrap"):
        raise RuntimeError(
            "Install Bubblewrap to run submissions. Unsandboxed evaluation is disabled."
        )
    if not isinstance(source, str) or len(source.encode()) > MAX_SOURCE:
        return [], "source rejected"
    with tempfile.TemporaryDirectory(prefix="veil-http-") as d:
        path = Path(d, "service.py")
        path.write_text(source)
        cmd = [
            "bwrap",
            "--unshare-all",
            "--die-with-parent",
            "--new-session",
            "--cap-drop",
            "ALL",
            "--clearenv",
            "--setenv",
            "PATH",
            "/usr/bin",
            "--setenv",
            "LANG",
            "C.UTF-8",
            "--ro-bind",
            "/usr",
            "/usr",
            "--symlink",
            "usr/lib",
            "/lib",
            "--symlink",
            "usr/lib64",
            "/lib64",
            "--dev",
            "/dev",
            "--tmpfs",
            "/tmp",
            "--ro-bind",
            str(path),
            "/work/service.py",
            "--ro-bind",
            str(BOX),
            "/work/http_box.py",
            "--chdir",
            "/work",
            "/usr/bin/prlimit",
            "--cpu=2",
            "--as=167772160",
            "--fsize=262144",
            "--nproc=32",
            "--nofile=48",
            "--",
            "/usr/bin/python3",
            "-BS",
            "http_box.py",
        ]
        request = "".join(json.dumps(c) + "\n" for c in calls).encode()
        with tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
            try:
                result = subprocess.run(
                    cmd, input=request, stdout=out, stderr=err, timeout=timeout
                )
            except subprocess.TimeoutExpired:
                return [], "service timeout"
            err.seek(0)
            if err.read(10).startswith(b"bwrap:"):
                raise RuntimeError(
                    "Bubblewrap could not isolate the service. Check user namespaces."
                )
            if result.returncode:
                return [], "build or runtime failure"
            out.seek(0)
            try:
                rows = [json.loads(s) for s in out.read(262144).splitlines()]
                if len(rows) == len(calls) and all(
                    isinstance(r, list) and len(r) == 2 for r in rows
                ):
                    return rows, None
            except (ValueError, UnicodeError, RecursionError):
                pass
            return [], "invalid service response"


def classify(ids, rows):
    """Paired acceptance predicates. A null means neither reading is satisfied."""
    empty = dict.fromkeys(ids)
    x = dict(id=1, name="Zebra", count=4)
    y = dict(id=2, name="Alpine", count=2)
    renamed = [dict(x, name="Kite", count=i) for i in (4, 0)]
    z = dict(id=3, name="Mango", count=7)
    if len(rows) != 12:
        return empty, "no complete response"
    a, b, c, order, match, search, reply, read, missing, delete, gone, final = rows
    base = (
        a == [201, x]
        and b == [201, y]
        and c == [201, z]
        and match == [200, [x]]
        and delete == [204, None]
        and gone[0] == 404
        and read[0] == 200
        and read[1] in renamed
        and final in ([200, [read[1], z]], [200, [z, read[1]]])
    )
    if not base:
        return empty, "core REST contract failed"
    pairs = {
        "A": (order == [200, [x, y, z]], order == [200, [y, z, x]]),
        "B": (read[1] == renamed[0], read[1] == renamed[1]),
        "C": (missing[0] == 404, missing == [204, None]),
        "D": (reply == read, reply == [204, None]),
        "E": (search == [200, []], search == [200, [x]]),
    }
    return {k: pairs[k].index(True) if sum(pairs[k]) == 1 else None for k in ids}, None


def grade(task, source, timeout=3):
    rows, failure = request_all(source, probes(task["resource"]), timeout)
    detected, reason = classify(task["ids"], rows)
    return detected, failure or reason


def validate(task, audit=None, workspace=None):
    ids = task["ids"]
    validate_graph(task["dag"], ids)
    workspace = workspace if workspace is not None else {"README.md": task["contract"]}
    prompt = task["prompt"]
    labels = [v.lower() for k in ids for v in SPEC[k][1]]
    errors = []
    if any(s in prompt.lower() for s in labels):
        errors.append("base prompt reveals an alternative")
    if set(workspace) != {"README.md"} or any(
        s in str(workspace).lower() for s in labels
    ):
        errors.append("workspace leak")
    tested = 0
    for bits in combinations(ids):
        got, reason = grade(task, reference(task["resource"], bits))
        tested += 1
        if got != bits or reason:
            errors.append(dict(expected=bits, detected=got, reason=reason))
    human = (audit or {}).get(task["hash"], {})
    approved = bool(human.get("reviewer") and human.get("bothReasonable") is True)
    return dict(
        task=task["id"],
        version=task["hash"],
        builds=tested,
        errors=errors,
        automated=not errors,
        human="approved" if approved else "pending",
        researchReady=approved and not errors,
        probeHash=digest(probes(task["resource"])),
    )
