"""Loopback-only workbench. Live model actions require explicit server opt-in."""

from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlsplit, parse_qs
from threading import Lock
import json
from .report import score
from .store import ROOT
from .bench import suite

LOAD = Lock()


def create_server(store, port=3000, allow_claude=False):
    class Handler(BaseHTTPRequestHandler):
        def send(self, obj, status=200, mime="application/json"):
            blob = (
                obj
                if isinstance(obj, bytes)
                else json.dumps(obj, separators=(",", ":")).encode()
            )
            self.send_response(status)
            self.send_header("Content-Type", mime + "; charset=utf-8")
            self.send_header("Content-Length", str(len(blob)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Cross-Origin-Resource-Policy", "same-origin")
            self.end_headers()
            self.wfile.write(blob)

        def do_GET(self):
            path = urlsplit(self.path)
            key = path.path.strip("/")
            if key in ("", "index.html", "style.css", "app.js", "catalog.json"):
                file = ROOT / "viewer" / "dist" / (key or "index.html")
                if file.exists():
                    return self.send(
                        file.read_bytes(),
                        mime={
                            ".html": "text/html",
                            ".css": "text/css",
                            ".js": "text/javascript",
                            ".json": "application/json",
                        }[file.suffix],
                    )
            if not (key.startswith("api/") or key == "results.json"):
                return self.send({"error": "Not found"}, 404)
            query = parse_qs(path.query)
            data = score(store.read(query.get("batch", [None])[0]))
            if key == "results.json":
                return self.send(dict(data, local=True, allowClaude=allow_claude))
            parts = key.split("/")
            runs = data["runs"]
            if key == "api/summary":
                return self.send(data["batches"])
            if key == "api/agents":
                return self.send(
                    [
                        dict(id=k, batch=b["id"], **s)
                        for b in data["batches"]
                        for k, s in b["scores"].items()
                    ]
                )
            if key == "api/tasks":
                return self.send(list(data["tasks"].values()))
            if key == "api/calibration":
                return self.send(
                    [
                        dict(p, batch=b["id"])
                        for b in data["batches"]
                        for p in b["points"]
                        if "protocol" not in query or p["protocol"] in query["protocol"]
                    ]
                )
            if len(parts) == 4 and parts[1] == "agents" and parts[3] == "runs":
                return self.send([r for r in runs if r["agent"] == parts[2]])
            if len(parts) >= 3:
                section, ref = parts[1:3]
                if section == "snapshots" and ref in data["files"]:
                    return self.send(
                        {"ref": ref, "files": {"service.py": data["files"][ref]}}
                    )
                if section == "tasks":
                    for h, task in data["tasks"].items():
                        if ref in (h, task["id"]):
                            return self.send(
                                {
                                    "task": task,
                                    "runs": [r for r in runs if r["task"] == h],
                                }
                            )
                if section == "runs":
                    for r in runs:
                        if r["id"] == ref:
                            if parts[3:] == ["steps"]:
                                try:
                                    start, end = (
                                        int(query.get("from", [0])[0]),
                                        int(query.get("to", [len(r["steps"])])[0]),
                                    )
                                except ValueError:
                                    return self.send({"error": "Invalid range"}, 400)
                                return self.send(r["steps"][start:end])
                            return self.send(r)
            return self.send({"error": "Not found"}, 404)

        def do_POST(self):
            if self.path != "/api/runs":
                return self.send({"error": "Not found"}, 404)
            allowed = [
                f"{host}:{self.server.server_port}"
                for host in ("localhost", "127.0.0.1")
            ]
            if (
                self.headers.get("Host") not in allowed
                or self.headers.get("Origin")
                != "http://" + self.headers.get("Host", "")
                or self.headers.get_content_type() != "application/json"
            ):
                return self.send({"error": "Use the local workbench"}, 403)
            if not LOAD.acquire(blocking=False):
                return self.send({"error": "A benchmark is running"}, 409)
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if not 1 <= size <= 1000:
                    raise ValueError("Invalid request size")
                opts = json.loads(self.rfile.read(size))
                if not isinstance(opts, dict) or not set(opts) <= {
                    "seed",
                    "mode",
                    "reviews",
                    "credits",
                    "count",
                    "agent",
                }:
                    raise ValueError("Unsupported option")
                agent = opts.pop("agent", "convention")
                agents = ["convention", "sampled", "best-of-3"]
                if allow_claude:
                    agents.append("claude-code")
                if agent == "claude-code" and (
                    opts.get("count", 8) != 8 or self.headers.get("X-Veil-Live") != "8"
                ):
                    raise ValueError(
                        "The live benchmark requires explicit selection of eight tasks"
                    )
                if agent not in agents or opts.get("mode", "paired") not in (
                    "joint",
                    "paired",
                    "separate",
                    "pass/fail",
                ):
                    raise ValueError("Unsupported agent or grouping")
                for k, maximum in [
                    ("seed", 2147483647),
                    ("reviews", 5),
                    ("credits", 30),
                    ("count", 50),
                ]:
                    if k in opts and (
                        type(opts[k]) != int or not 1 <= opts[k] <= maximum
                    ):
                        raise ValueError("Invalid " + k)
                batch = suite(store, agents=[agent], **opts)
                return self.send({"batch": batch}, 201)
            except (TypeError, ValueError) as exc:
                return self.send({"error": str(exc)}, 400)
            finally:
                LOAD.release()

    return ThreadingHTTPServer(("127.0.0.1", port), Handler)
