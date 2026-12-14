"""Tie a single local lab run to its server, including detached client sessions.

The parent owns the only writer of a private pipe. Closing it or losing the
server stops the runner. A kernel file lock covers the short cleanup window
across server restarts. Reaping is confined to this guard's own descendants.
"""

import ctypes
import fcntl
import os
import select
import signal
import subprocess
import sys
import time
from pathlib import Path

PR_SET_CHILD_SUBREAPER = 36
SCRIPT = Path(__file__).resolve().with_name("run_veil.py")


def closed(timeout=0):
    readable, _, _ = select.select([sys.stdin], [], [], timeout)
    return bool(readable) and not os.read(sys.stdin.fileno(), 1)


def clean_descendants():
    # Called after the runner itself has exited. Orphaned children are now
    # ours, even if a signed-in client created its own process group.
    children = Path(f"/proc/self/task/{os.getpid()}/children")
    while True:
        try:
            if os.waitpid(-1, os.WNOHANG)[0]:
                continue
        except ChildProcessError:
            return
        for pid in children.read_text().split():
            try:
                # An unreaped direct child cannot be reused as a process ID.
                os.kill(int(pid), signal.SIGKILL)
            except ProcessLookupError:
                pass
        time.sleep(0.02)


def run():
    canceled = False

    def stop(*_):
        nonlocal canceled
        canceled = True

    signal.signal(signal.SIGINT, stop)
    signal.signal(signal.SIGTERM, stop)
    if (
        sys.platform != "linux"
        or not Path(f"/proc/self/task/{os.getpid()}/children").is_file()
    ):
        return 78
    if ctypes.CDLL(None).prctl(PR_SET_CHILD_SUBREAPER, 1, 0, 0, 0):
        return 78
    with open("../.episode.lock", "a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return 75
        if canceled or closed():
            return 130
        child = subprocess.Popen(
            [sys.executable, "-B", str(SCRIPT), *sys.argv[1:]],
            start_new_session=True,
            stdin=subprocess.DEVNULL,
        )
        try:
            while child.poll() is None:
                if canceled or closed(0.1):
                    canceled = True
                    break
        finally:
            if child.poll() is None:
                os.killpg(child.pid, signal.SIGINT)
                try:
                    child.wait(timeout=4)
                except subprocess.TimeoutExpired:
                    os.killpg(child.pid, signal.SIGKILL)
                    child.wait()
            clean_descendants()
        return 130 if canceled else child.returncode


if __name__ == "__main__":
    raise SystemExit(run())
