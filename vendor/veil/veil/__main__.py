"""python3 -m veil --help"""

import argparse
import json
from pathlib import Path
from .store import Store, DEFAULT, ROOT
from .tasks import generate, LEVELS
from .bench import check_bank, calibrate, suite
from .report import export, score, verify
from .server import create_server


def main():
    parser = argparse.ArgumentParser(prog="veil")
    parser.add_argument("--db", type=Path, default=DEFAULT)
    sub = parser.add_subparsers(dest="action", required=True)
    bank = sub.add_parser("validate")
    bank.add_argument("--count", type=int, default=50)
    bank.add_argument("--audit", type=Path)
    bank.add_argument("--choices", type=int, choices=[3, 4, 5])
    sub.add_parser("calibrate")
    sub.add_parser("verify").add_argument("--regrade", action="store_true")
    run = sub.add_parser("run")
    run.add_argument(
        "--agents",
        nargs="+",
        choices=["convention", "sampled", "best-of-3", "claude-code"],
        default=["convention"],
    )
    run.add_argument("--model", default="haiku")
    run.add_argument("--seed", type=int, default=42)
    run.add_argument("--count", type=int, default=8)
    run.add_argument("--repeats", type=int, default=1)
    run.add_argument("--choices", type=int, choices=[3, 4, 5], default=3)
    run.add_argument("--mixed", action="store_true")
    run.add_argument(
        "--mode",
        default="paired",
        help="paired, joint, separate, pass/fail or an exact partition e.g. AB|C",
    )
    run.add_argument("--hint", choices=LEVELS, default="none")
    run.add_argument("--credits", type=float)
    run.add_argument("--reviews", type=int, default=2)
    run.add_argument("--seconds", type=int, default=90)
    run.add_argument("--token-rate", type=int, default=10000)
    run.add_argument("--name")
    run.add_argument(
        "--research", action="store_true", help="Require human signoff before starting"
    )
    stats = sub.add_parser("report")
    stats.add_argument("--batch")
    ex = sub.add_parser("export")
    ex.add_argument(
        "path", type=Path, nargs="?", default=ROOT / "viewer/dist/results.json"
    )
    ex.add_argument("--batch")
    serve = sub.add_parser("serve")
    serve.add_argument("--port", type=int, default=3000)
    serve.add_argument(
        "--allow-claude",
        action="store_true",
        help="Enable live Claude runs from the loopback viewer",
    )
    args = parser.parse_args()
    s = Store(args.db)
    if args.action == "validate":
        audit = json.loads(args.audit.read_text()) if args.audit else None
        checks = check_bank(
            s, [generate(i, args.choices) for i in range(args.count)], audit, force=True
        )
        print(json.dumps(checks, indent=2))
        return int(any(c["errors"] for c in checks))
    if args.action == "verify":
        print("Verified", verify(score(s.read()), args.regrade), "persisted episodes")
        return
    if args.action == "export":
        print("Exported", export(s, args.path, args.batch), "runs to", args.path)
        return
    if args.action == "serve":
        with create_server(s, args.port, args.allow_claude) as server:
            print(f"Local viewer on http://127.0.0.1:{server.server_port}", flush=True)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass
        return
    if args.action == "run":
        batch = suite(
            s,
            agents=args.agents,
            count=args.count,
            n=None if args.mixed else args.choices,
            seed=args.seed,
            repeats=args.repeats,
            mode=args.mode,
            hint=args.hint,
            reviews=args.reviews,
            credits=args.credits,
            seconds=args.seconds,
            model=args.model,
            token_rate=args.token_rate,
            name=args.name,
            research=args.research,
        )
    elif args.action == "calibrate":
        batch = calibrate(s)
    else:
        batch = args.batch
    data = score(s.read(batch))
    for b in data["batches"]:
        if b["kind"] == "diagnostic" and batch is None:
            continue
        print(b["id"], b["name"])
        for k, x in b["scores"].items():
            print(
                f"  {k}   {x['wins']}/{x['n']} confirmed   {x['rate']:.1%}   {x['credits']:.4f} credits   {x['tokens']:,} tokens"
            )
        if b["kind"] == "calibration":
            for pt in b["points"]:
                print(
                    f"  {pt['protocol']}   observed {pt['observed']:.1%}   predicted {pt['predicted']:.1%}"
                )
    if args.action == "run" and any(r["exit"] == "crash" for r in data["runs"]):
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
