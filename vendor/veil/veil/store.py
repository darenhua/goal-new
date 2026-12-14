"""SQLite is the source of truth. A committed episode and its snapshots are atomic."""

from pathlib import Path
from datetime import datetime, timezone
import sqlite3
import json
import uuid
import hashlib
import contextlib

ROOT = Path(__file__).resolve().parent.parent
DEFAULT = ROOT / "data" / "veil.sqlite3"


def now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def uid():
    return uuid.uuid4().hex[:16]


def sha(content):
    return hashlib.sha256(content.encode()).hexdigest()


class Store:
    def __init__(self, path=DEFAULT):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as db:
            db.executescript("""
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS batches(id TEXT PRIMARY KEY, meta TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY, batch TEXT REFERENCES batches(id), data TEXT NOT NULL);
            CREATE INDEX IF NOT EXISTS runs_batch ON runs(batch);
            CREATE TABLE IF NOT EXISTS tasks(hash TEXT PRIMARY KEY, data TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS files(hash TEXT PRIMARY KEY, content TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS checks(hash TEXT PRIMARY KEY, data TEXT NOT NULL);
            """)

    @contextlib.contextmanager
    def connect(self):
        with contextlib.closing(sqlite3.connect(self.path, timeout=20)) as db:
            db.execute("PRAGMA foreign_keys=ON")
            with db:
                yield db

    def validation(self, report):
        with self.connect() as db:
            db.execute(
                "INSERT OR REPLACE INTO checks VALUES(?,?)",
                (report["version"], json.dumps(report)),
            )

    def checked(self, task):
        with self.connect() as db:
            row = db.execute(
                "SELECT data FROM checks WHERE hash=?", (task["hash"],)
            ).fetchone()
            return json.loads(row[0]) if row else None

    def start(self, name, **props):
        batch = dict(id=uid(), name=name, created=now(), **props)
        with self.connect() as db:
            db.execute(
                "INSERT INTO batches VALUES(?,?)", (batch["id"], json.dumps(batch))
            )
        return batch["id"]

    def commit(self, task, run, sources):
        with self.connect() as db:
            db.execute(
                "INSERT OR IGNORE INTO tasks VALUES(?,?)",
                (task["hash"], json.dumps(task)),
            )
            for ref, content in sources.items():
                if ref != sha(content):
                    raise ValueError("Snapshot hash mismatch")
                db.execute("INSERT OR IGNORE INTO files VALUES(?,?)", (ref, content))
            db.execute(
                "INSERT INTO runs VALUES(?,?,?)",
                (run["id"], run["batch"], json.dumps(run)),
            )

    def read(self, batch=None):
        clause, args = (" WHERE id=?", (batch,)) if batch else ("", ())
        with self.connect() as db:
            db.execute("BEGIN")
            batches = [
                json.loads(r[0])
                for r in db.execute(
                    "SELECT meta FROM batches" + clause + " ORDER BY rowid DESC", args
                )
            ]
            runs = [
                json.loads(r[0])
                for r in db.execute(
                    "SELECT data FROM runs"
                    + clause.replace("id", "batch")
                    + " ORDER BY rowid",
                    args,
                )
            ]
            tasks = {r["task"] for r in runs}
            hashes = {s["file"] for r in runs for s in r["steps"] if s.get("file")}

            def select(table, column, keys, decode=json.loads):
                return {
                    k: decode(v)
                    for k, v in db.execute(f"SELECT hash,{column} FROM {table}")
                    if k in keys
                }

            definitions = select("tasks", "data", tasks)
            # Concurrent workers finish in variable order. Expose stable task order.
            runs.sort(
                key=lambda r: (
                    r["batch"],
                    definitions[r["task"]]["index"],
                    r["agent"],
                    r["seed"],
                )
            )
            return dict(
                batches=batches,
                runs=runs,
                tasks=definitions,
                checks=select("checks", "data", tasks),
                files=select("files", "content", hashes, str),
            )
