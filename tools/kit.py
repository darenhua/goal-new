"""Assemble a reproducible, self-contained local source kit from an allowlist."""

import hashlib
import os
import re
import sqlite3
import sys
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
grader = Path(os.environ.get("VEIL_DIR", root / "vendor" / "veil")).resolve()
paths = [
    "README.md",
    "package.json",
    "package-lock.json",
    ".prettierrc.json",
    ".gitignore",
    ".gitattributes",
    "vendor/veil/README.md",
    "eval/trace-review.json",
    "cli.mjs",
    "lib/*.mjs",
    "local/*.mjs",
    "agents/*.mjs",
    "agents/*.py",
    "ui/*.mjs",
    "ui/*.css",
    "ui/*.woff2",
    "ui/index.html",
    "test/*.mjs",
    "test/*.py",
    "tools/*.py",
    "tools/*.mjs",
    "eval/*.py",
    "eval/*.mjs",
    "eval/PROTOCOL.md",
    "eval/scores.json",
    "examples/*.json",
    "licenses/*.txt",
    "docs/*.md",
    "docs/*.json",
    "docs/images/*.png",
    "docs/source/*.md",
    "evidence/combined.sqlite3",
    "evidence/runs/*.json",
    "evidence/manual/*.json",
    "dist/Realizing-Intent.html",
    "dist/veil-paired.html",
]
for version in ("frozen", "alternatives"):
    for part in [
        "lib/*.mjs",
        "agents/*.mjs",
        "agents/sandbox.py",
        "tools/author.mjs",
        "eval/episode.mjs",
        "eval/PROTOCOL.md",
        "eval/run_veil.py",
    ]:
        paths.append(f"evidence/{version}/{part}")
top = "Realizing-Intent-kit/"
header = """# Realizing Intent

Open [the workspace](realizing-intent/dist/Realizing-Intent.html) for the portable edition or [the complete episode viewer](realizing-intent/dist/veil-paired.html). For coding agents, start the server from this directory.

```sh
cd realizing-intent
node cli.mjs serve
```

Open [the local app](http://127.0.0.1:4177/). Read [the project guide](realizing-intent/README.md) for a six-step replay and your first coding exercise. The bundled vendor/veil folder holds the matching Python grader and viewer templates. It is a subset of the companion project for local evaluation and practice.

To verify the unpacked files before starting, run `sha256sum -c SHA256SUMS` here on Linux.
"""
sensitive = re.compile(
    rb"(?i)(?:\b(?:sk-(?:ant-|proj-)?|gh[pousr]_|github_pat_|xox[bpra]-)[a-z0-9_-]{18,}|bearer\s+[a-z0-9_\-+/.=]{12,}|PRIVATE KEY-----|/(?:home|Users|tmp)/[a-z0-9])"
)


def add_tree(content, owner, location, patterns):
    for pattern in patterns:
        found = sorted(location.glob(pattern))
        if not found:
            raise SystemExit("Missing kit component " + pattern)
        for f in found:
            if (
                not f.is_file()
                or f.is_symlink()
                or not f.resolve().is_relative_to(location)
            ):
                raise SystemExit("Invalid path " + str(f))
            name = owner + "/" + f.relative_to(location).as_posix()
            if name in content:
                raise SystemExit("Duplicate entry " + name)
            b = f.read_bytes()
            if (
                owner == "realizing-intent"
                and name.split("/")[1] in ("dist", "examples", "evidence")
                and f.suffix in {".json", ".html", ".sqlite3"}
                and sensitive.search(b)
            ):
                raise SystemExit("Check private data in " + name)
            content[name] = b


def assemble(dest):
    db = root / "evidence/combined.sqlite3"
    if (
        db.with_name(db.name + "-wal").exists()
        and db.with_name(db.name + "-wal").stat().st_size
    ):
        raise SystemExit("Finish the database backup before packaging")
    con = sqlite3.connect(db.as_uri() + "?mode=ro", uri=True)
    try:
        if con.execute("pragma integrity_check").fetchone() != ("ok",) or con.execute(
            "select count(*) from runs"
        ).fetchone() != (72,):
            raise SystemExit("Check the database before packaging")
    finally:
        con.close()
    content = {"README.md": header.encode()}
    add_tree(content, "realizing-intent", root, paths)
    add_tree(
        content,
        "realizing-intent/vendor/veil",
        grader,
        [
            "veil/*.py",
            "viewer/dist/index.html",
            "viewer/dist/app.js",
            "viewer/dist/style.css",
        ],
    )
    content["SHA256SUMS"] = "".join(
        hashlib.sha256(b).hexdigest() + "  " + k + "\n"
        for k, b in sorted(content.items())
    ).encode()
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.suffix != ".zip":
        raise SystemExit("Choose a .zip filename")
    with zipfile.ZipFile(
        dest, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9
    ) as archive:
        for name, data in sorted(content.items()):
            spec = zipfile.ZipInfo(top + name, date_time=(2026, 12, 14, 0, 0, 0))
            spec.create_system = 3
            spec.external_attr = (
                0o100755 if name.endswith("/cli.mjs") else 0o100644
            ) << 16
            archive.writestr(
                spec, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9
            )
    with zipfile.ZipFile(dest) as archive:
        if archive.testzip() is not None:
            raise SystemExit("CRC failure")
    print(
        len(content),
        "files",
        dest,
        "SHA-256",
        hashlib.sha256(dest.read_bytes()).hexdigest(),
    )


if __name__ == "__main__":
    assemble(
        Path(sys.argv[1])
        if len(sys.argv) > 1
        else root / "dist/Realizing-Intent-source.zip"
    )
