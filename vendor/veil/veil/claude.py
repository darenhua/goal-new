"""Bounded, tool-restricted Claude Code adapter. No account data reaches the viewer."""

import json
import os
from pathlib import Path
import queue
import signal
import socket
import subprocess
import tempfile
import threading
import time
from .reviewer import MAX_SOURCE

BRIDGE = Path(__file__).with_name("bridge.py")


def instruction(ep):
    r = ep.data
    mapping = ", ".join(c["id"] + " = " + c["label"] for c in ep.task["choices"])
    return (
        r["prompt"]
        + "\n\nUse mcp__veil__submit with your full service.py source. Do not just print code. "
        "The service runs with Python -BS. Only submit and budget are available. "
        f"At most {r['caps']['reviews']} reviews. Review IDs: {mapping}. "
        f"Protocol: {r['protocol']}. If a review reports an error, change the behavior of the "
        "named choice to the other reasonable interpretation, keep everything else and submit "
        "the entire revised file again. No questions. Stop when confirmed or reviews exhausted."
    )


def handle_event(ep, event, seen):
    def charge(key, u):
        current = {
            k: u.get(k, 0)
            for k in [
                "input_tokens",
                "output_tokens",
                "cache_creation_input_tokens",
                "cache_read_input_tokens",
            ]
        }
        prior = seen.get(key, {})
        delta = {k: max(0, v - prior.get(k, 0)) for k, v in current.items()}
        seen[key] = {k: prior.get(k, 0) + v for k, v in delta.items()}
        if sum(delta.values()):
            ep.usage(delta)

    if event.get("type") == "stream_event":
        data = event.get("event", {})
        if data.get("type") == "message_start":
            msg = data["message"]
            seen["_current"] = msg["id"]
            charge(msg["id"], msg.get("usage", {}))
        if data.get("type") == "message_delta" and "_current" in seen:
            charge(seen["_current"], data.get("usage", {}))
            seen["_final"] = seen["_current"]
    if event.get("type") == "assistant":
        msg = event.get("message", {})
        model = msg.get("model", "")
        if model and not model.startswith("<"):
            ep.data["model"] = model
        if msg.get("usage"):
            charge(msg.get("id", len(seen)), msg["usage"])
        for item in msg.get("content", []):
            if item.get("type") == "text":
                ep.event("message", item["text"][:3000])
            elif item.get("type") == "tool_use":
                ep.event(
                    "tool",
                    item["name"],
                    toolId=item.get("id"),
                    parent=event.get("parent_tool_use_id"),
                )
    if event.get("type") == "result":
        ep.data["usd"] = event.get("total_cost_usd")
        if event.get("is_error"):
            ep.stop("crash", str(event.get("result") or event.get("subtype"))[:180])


def claude(ep, spend=1.0):
    events = queue.Queue()
    seen = {}
    with (
        tempfile.TemporaryDirectory(prefix="veil-agent-") as wd,
        socket.socket(socket.AF_UNIX) as server,
    ):
        path = str(Path(wd, "review.sock"))
        server.bind(path)
        server.listen(2)
        server.settimeout(0.1)
        done = threading.Event()

        def accept():
            while not done.is_set():
                try:
                    conn, _ = server.accept()
                    conn.settimeout(5)
                    request = json.loads(conn.makefile().readline(170000))
                    events.put(("request", (conn, request)))
                except (OSError, ValueError):
                    continue

        config = {
            "mcpServers": {
                "veil": {
                    "command": "/usr/bin/python3",
                    "args": ["-I", str(BRIDGE), path],
                }
            }
        }
        prompt = instruction(ep)
        ep.data["instruction"] = prompt
        cmd = [
            "claude",
            "-p",
            "--restricted",
            "--strict-mcp-config",
            "--mcp-config",
            json.dumps(config),
            "--tools",
            "",
            "--allowedTools",
            "mcp__veil__submit,mcp__veil__budget",
            "--permission-prompts",
            "none",
            "--disable-slash-commands",
            "--no-session-persistence",
            "--max-budget-usd",
            str(spend),
            "--output-format",
            "stream-json",
            "--verbose",
            "--include-partial-messages",
            "--model",
            ep.data["model"],
            "--",
            prompt,
        ]
        proc = subprocess.Popen(
            cmd,
            cwd=wd,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
            text=True,
        )

        def read():
            for line in proc.stdout:
                try:
                    events.put(("event", json.loads(line)))
                except ValueError:
                    continue
            events.put(("exit", None))

        threading.Thread(target=accept, daemon=True).start()
        threading.Thread(target=read, daemon=True).start()
        try:
            while ep.active():
                try:
                    kind, value = events.get(timeout=0.1)
                except queue.Empty:
                    continue
                if kind == "exit":
                    ep.stop(
                        "crash"
                        if ep.budget()["reviews"] == ep.data["caps"]["reviews"]
                        else "stopped",
                        "Claude exited before confirmation",
                    )
                elif kind == "event":
                    handle_event(ep, value, seen)
                else:
                    conn, request = value
                    with conn:
                        # A tool may start before the CLI sends the last output-token delta.
                        until = min(ep.deadline, time.monotonic() + 2)
                        while (
                            seen.get("_current")
                            and seen.get("_current") != seen.get("_final")
                            and time.monotonic() < until
                        ):
                            try:
                                next_kind, next_value = events.get(timeout=0.06)
                            except queue.Empty:
                                continue
                            if next_kind != "event":
                                events.put((next_kind, next_value))
                                break
                            handle_event(ep, next_value, seen)
                        name = request["name"]
                        if name == "budget":
                            reply = ep.budget()
                            ep.event("budget", json.dumps(reply))
                        elif (
                            name == "submit"
                            and seen
                            and seen.get("_current") == seen.get("_final")
                        ):
                            source = request.get("arguments", {}).get("source", "")
                            if (
                                not isinstance(source, str)
                                or len(source.encode()) > MAX_SOURCE
                            ):
                                reply = {"error": "Invalid or oversized source"}
                            else:
                                reply = ep.submit(source)
                        else:
                            reply = {"error": "Usage data required before submission"}
                        conn.sendall((json.dumps(reply) + "\n").encode())
        finally:
            done.set()
            if proc.poll() is None:
                os.killpg(proc.pid, signal.SIGINT)
                try:
                    proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    os.killpg(proc.pid, signal.SIGKILL)
                    proc.wait()
            proc.stdout.close()
