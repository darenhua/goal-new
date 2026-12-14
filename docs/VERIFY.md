# Verification and packaging

[Start here](../README.md) · [Evaluation protocol and results](EVALUATION.md)

## Tested setup

The project ran on Linux with Node 24.22.3, npm 11.19.1, Python 3.12.3 and Google Chrome 158. Browser automation uses the pinned `playwright-core` dependency and the Chrome executable at `/usr/bin/google-chrome`. Set the `CHROME` environment variable for a different path. The development tools also include esbuild, Prettier and the two local font packages. A normal server launch needs only Node.

Git, Linux user namespaces, Bubblewrap (`bwrap`), `prlimit` and system Python are used by the integration tests. Verify the environment with `node --version`, `python3 --version`, `git --version`, `bwrap --version` and `prlimit --version`. On a machine without these capabilities you can still use the standalone manual workspace.

The repository and the source kit include the exact Python files and viewer templates from the companion `veil` project under `vendor/veil`. Set `VEIL_DIR` to the absolute path of the matching checkout if needed.

## Complete offline verification

Install the development dependencies from the lockfile once. After installation, the verification command makes no model calls. It runs prerecorded sources in isolated local checks and drives a real browser. No paid credentials are required.

```sh
npm ci
npm run verify
```

The stages can also be run independently.

| Command | What it verifies or rebuilds |
| --- | --- |
| `npm run regrade` | All stored HTTP grades, cohort membership, metering, available context and prompt hashes, 48 paired traces, score JSON and standalone viewer. |
| `npm run portable` | Bundle UI, styles, fonts, example projects, example jobs and score data into one HTML file. |
| `npm test` | Reducer, generated sequences, algorithms, selected files, checked-in evidence, provider boundaries, queue, concurrency, bridge, CLI and document links. Includes a forced shutdown of a disposable lab server with a fixture client and a partial regrade without new calls. |
| `python3 -B test/test_eval.py -v` | Public prompt boundary, interrupted billing, missing and duplicate records, digest checks, flag-only corrections, local single-worker lessons, deterministic viewer data and actual Tickets practice sources. |
| `PORTABLE=1 node test/browser.mjs` | Six-step replay, deep edits, contribution map, project review, Markdown export, judgment, work blocks, dispatch controls, cumulative and incremental patch downloads, small screens, portable persistence and recorded projects. |
| `node test/workflows.mjs` | All four manual paths. Fresh exports are saved in `.local/workflows`. Command IDs vary between runs. |
| `node test/chat-browser.mjs` | Chat drafts, exact subject review and confirmation that no dispatch occurs. |
| `node test/adaptive-browser.mjs` | A fixture coordinator asks at a child. Answer, reload, preview a separate assignment, approve, execute Python, review and leave product judgment open. |
| `node test/lab-browser.mjs` | Run the benchmark CLI with a disposable client fixture, check the paid-use prompt, open the saved viewer in a second browser page, import the submission as an unaccepted project, regrade a new calibration and verify a missing submission is flagged. |
| `node test/veil-viewer.mjs` | All 72 offline episode routes and previews, batch tables, agent detail pages, staged drafts and calibration views. |
| `npm run screens` | Regenerate the guide screenshots using a fresh throwaway project store. |
| `npm run kit` | Build `dist/Realizing-Intent-source.zip` from the allowlist and verify the archive CRCs. |

`npm run examples` rebuilds the five hand-authored domain fixtures. It leaves the live examples alone. The distributed evidence and historical controller copies should remain unchanged. A new release can be extracted into an empty directory and verified with `sha256sum -c SHA256SUMS` from the kit root.

## Opt-in live exercises

These use connected providers and can incur costs. The normal test suite does not invoke them.

- `node eval/counter.mjs --live` starts a bounded Python implementation and review in a fresh local output directory.
- `node eval/journey.mjs demo --live` uses a scripted demonstration operator in `.local/journey`. The fixture expects two planned parts. Existing recorded jobs there are resumed. A different live plan, refusal or implementation can cause this deliberately strict demonstration to stop.
- `node test/live-browser.mjs --live` drives the Tickets exercise. It checks specific expected disclosures from a recorded path. Fresh providers can make different choices.
- `node test/adaptive-browser.mjs --live` runs a separate page-counting exercise. The scripted operator answers a question and adds a test case. A new coordinator may make a different decision. Logs and screenshots are written under `.local/adaptive`.
- [Fresh benchmark commands](EVALUATION.md) use separate SQLite databases. Preserve the exact submitted sources and account for incomplete attempts.

The source kit excludes the local workspace, chat handoffs, scratch experiments, reviewer transcripts, client configuration, credentials and installed npm packages. It includes only project sources, documentation, tests, the supplied design files, designated public examples and the benchmark evidence needed to inspect or reproduce the results.
