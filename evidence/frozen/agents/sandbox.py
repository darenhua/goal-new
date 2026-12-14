"""Execute only explicit Python checks on a disposable, offline copy of files."""

import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile


def verify(files, check):
    if not shutil.which("bwrap") or not shutil.which("prlimit"):
        raise ValueError("Checks need Linux, Bubblewrap and prlimit")
    if not isinstance(check, str) or not check.strip() or len(check.encode()) > 24000:
        raise ValueError("Supply a Python check of up to 24 KB")
    with tempfile.TemporaryDirectory(prefix="intent-check-") as tmp:
        root = pathlib.Path(tmp)
        for filename, source in files.items():
            if not all(
                re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]*", part)
                for part in filename.split("/")
            ):
                raise ValueError("Use simple relative file names")
            if filename == "_intent_check.py":
                raise ValueError("Check file name is reserved")
            path = root / filename
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(source)
        (root / "_intent_check.py").write_text(check)
        command = [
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
            tmp,
            "/work",
            "--chdir",
            "/work",
            "/usr/bin/prlimit",
            "--cpu=3",
            "--as=201326592",
            "--fsize=65536",
            "--nproc=24",
            "--nofile=48",
            "--",
            "/usr/bin/python3",
            "-BS",
            "_intent_check.py",
        ]
        with tempfile.TemporaryFile() as log:
            try:
                run = subprocess.run(
                    command,
                    timeout=6,
                    stdin=subprocess.DEVNULL,
                    stdout=log,
                    stderr=subprocess.STDOUT,
                )
            except subprocess.TimeoutExpired:
                return {
                    "status": "timeout",
                    "output": "The isolated check exceeded six seconds.",
                }
            log.seek(0)
            output = log.read(6000).decode("utf-8", "replace")
            return {
                "status": "passed" if run.returncode == 0 else "failed",
                "exit": run.returncode,
                "output": output,
            }


if __name__ == "__main__":
    try:
        request = json.load(sys.stdin)
        print(json.dumps(verify(request["files"], request["check"])))
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(json.dumps({"status": "unavailable", "output": str(exc)[:320]}))
