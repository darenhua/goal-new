# What the agents actually accomplished

[Start here](../README.md) · [Protocol](../eval/PROTOCOL.md) · [Score data](../eval/scores.json) · [Episode viewer](../dist/veil-paired.html)

On 14 December 2026 we recorded 48 live episodes in three matched cohorts and 24 synthetic controls. The reviewer re-executed the submitted sources against isolated HTTP probes. The [SQLite evidence](../evidence/combined.sqlite3) preserves the batch, task, submission, reply, grade and cost records. The frozen versions have separate [team](../evidence/frozen/) and [alternatives](../evidence/alternatives/) source copies.

**An HTTP confirmation means the submitted service passed the benchmark contract for that task.** It does not authorize a product acceptance. The synthetic controls measure the finite recovery model. Neither measure tells us that an arbitrary coding agent will achieve a user's private goal.

## Conditions

Every live pair used the same service, private target, three binary decisions, seed 42, no hints, the same choice labels, two ordered reviews, a 90-second limit and six credits at 10,000 metered tokens per credit. The first two decisions form the first group. The last decision forms the second group. A rejection names the errors in the first failing group. A subsequent review can reveal a mistake the agent could not see earlier.

Both sides used the signed-in Claude Code client. The resolved model for metered turns was `claude-haiku-5-5`. Two failed calls retained only the requested alias `haiku`. Direct Claude Code used the veil tool channel for budget and submissions. Realizing Intent used scoped JSON responses and a local controller. Both received the public task facts. They had different prompts, tools and accounting paths. The comparison is of those complete configurations.

The first eight services were a development pilot. The next cohorts were declared separately and used frozen copies. The alternatives policy was designed after observing the team's costs. Resource names differ but the task generator, behavior families and decision types overlap. This is a small descriptive study. There is no claim of independent held-out generalization, causal attribution to a role or comparable dollar cost. The excluded debugging pair and the extended Tickets practice are outside the 72 episodes.

## Measured results

| Cohort and agent | First confirmation | Final | Reviews | Choices gaining / losing credit | Tokens | Seconds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Pilot team | 5/8 | 7/8 | 11 | 3 / 0 | 354,782 | 506.036 |
| Pilot direct | 4/8 | 6/8 | 12 | 4 / 0 | 100,879 | 124.622 |
| Frozen team | 1/8 | 4/8 | 12 | 4 / 0 | 415,004 known | 587.173 |
| Frozen direct | 2/8 | 6/8 | 14 | 6 / 0 | 107,800 | 123.521 |
| Alternatives worker | 0/8 | 4/8 | 16 | 6 / 1 | 81,427 | 158.672 |
| Alternatives direct | 0/8 | 3/8 | 16 | 7 / 0 | 134,017 | 132.722 |

Seconds sum the recorded start-to-end times for the eight episodes in that arm. Tokens include recorded input, output, cache writes and cache reads. HTTP reviews are counted separately. A deterministic flag change consumes time and another HTTP review, with zero additional model tokens. The change columns count differences in the grader’s per-choice credit between submissions. A failed global check can remove credit even when a particular response did not change. These comparisons use the full post-run grade. The agent saw only the allowed reply.

### Pilot team

The first call sequence used coordination, implementation and independent review, with an optional second implementation and review. After HTTP feedback a single worker handled the correction. Both agents confirmed six services. The team also confirmed Games. Both missed Tickets. The controller evolved during development. The pilot lacks a frozen code digest and per-role prompt hashes.

### Frozen team

Both sides confirmed Projects, Habits, Cards and Films. Direct Claude Code also confirmed Pets and Bikes. Both left Tools and Snacks unconfirmed. There were two different kinds of incomplete team run.

- **Bikes** had two saved drafts and zero submissions. The last reviewer stopped without complete usage. Both drafts passed a separate post-run grade. That additional check counts for zero scored reviews and zero scored wins.
- **Snacks** had one rejected submission. Its next worker stopped without complete usage. There was no saved second candidate to grade.

The controller withheld the affected submissions because it could not establish the complete charge. Both remain unconfirmed in the original denominator. The direct bridge handles usage as streaming events. It does not implement the same withholding rule. Known tokens are a lower bound on reported provider activity for the frozen team. There were no separate late-usage events in these records.

![Metering and outcomes](images/evaluation.png)

### One worker with explicit alternatives

The worker received the service prompt and the public ambiguity labels. It wrote a Python handler that tried to cover two readings of each choice. It also explained those readings. The controller supplied a Boolean dictionary, initially all false. On rejection it changed only the flags named in the earned reply. The implementation below the header was checked byte for byte on all eight pairs. The reference answers, grader target and seed were excluded from the model context.

Both agents confirmed Classes and Teams. The worker also confirmed Podcasts and Cities. Only direct confirmed Flowers. Both missed Trails, Albums and Goals. In Albums the first reply disclosed B. The switch increased the count from 4 to 5 when the target required zero. The grader requires either 4 or 0 before it assigns individual choices, so all three lost eligibility. The recorded grade charged a regression on C. Replaying both sources corrected our original interpretation. DELETE on the missing album returned 404 both times. The PATCH response remained 200 both times, while the target required 204. This is evidence of an unexpected rename behavior and a limitation in grade attribution. The original failed score stands. In Goals, even a perfect first-group repair would have left D for another review.

This specialized policy assumes named binary choices and a worker that can anticipate both readings. It is available as an evaluation policy. The interactive general-purpose coding flow uses planning, workers and review on arbitrary scoped source files.

## Audit trail

| Batch | ID | Scope |
| --- | --- | --- |
| Calibration | `a3b07b99a38249be` | Every initial error set under three review protocols |
| Pilot | `4a325f70e49c41ea` | Services 0–7 |
| Frozen team | `f153c3f71eb74d6f` | Services 8–15 |
| Frozen alternatives | `3356f5beb0814b71` | Services 16–23 |

[report.py](../eval/report.py) checks batch completeness, uniqueness, task hashes, targets, budgets, models, allowed disclosures, role sequences and token totals. It runs the underlying grader. It creates 48 importable scientific traces and an offline viewer. A trace is a **post-run projection** of observations. Team investigation nodes illustrate how the reported mismatches entered the next attempt. The single-worker projection records its actual flags, replies and submissions. Direct projections contain submissions and replies. A rejection is preserved as a failure. Confirmation leaves human product approval open.

[audit.py](../eval/audit.py) checks the archived controller and grader source digests over the original hashed file lists. [audit.mjs](../eval/audit.mjs) uses those copies to reproduce the exact public context and reconstructable model prompts. Neither the client binaries nor a full operating-system image are covered by the source hashes. The logs record the client versions.

- All 14 frozen-team and 16 alternatives contexts matched. Seconds and remaining tokens gate execution. The replay checks that changing both allowances leaves those contexts unchanged.
- The frozen team reproduced 30 of 46 recorded role prompt hashes. Sixteen worker prompts included previous model answers that were not saved. The alternatives worker reproduced all eight prompt hashes.
- All 24 direct starting instructions matched the stored messages. All 16 available starting hashes matched. The direct client's private conversation and any unreported usage cannot be reconstructed.

## Beyond the score

The [Tickets practice trace](../examples/practice-live.json) starts from a rejected pilot submission. Two extra attempts still failed B. A scripted operator then clarified at B that renaming resets count. The next HTTP review disclosed C. Clarifying that deleting an absent ticket returns 204 led to confirmation on the fourth extra check. The [four run logs](../evidence/runs/practice-live.json) report 68,363 tokens. The five source snapshots are rechecked in the Python tests. There is no retrospective change to the pilot.

The [two-shift trace](../examples/journey-live.json) is a separate end-to-end integration exercise. Six assignments used 88,516 reported tokens. Claude Code planned and implemented two modules in parallel. A fresh Codex reviewer participated in each parent integration. The scripted operator introduced the identity correction and reused the original increment Return. A subsequent independent check covered all 16 four-order sequences with two different IDs sharing the name Chai. The original version failed and the corrected version passed. This extra check is separate from the original evidence.

The [standalone counter](../examples/counter-live.json) records a Python class, its isolated check and a Codex review. No product approval has been assigned to that example.

The [adaptive page counter](../examples/clarify-live.json) tests operator interaction outside the benchmark. The coordinator asked about `query-criterion@1` before requesting code. A scripted operator answered on the child, added a test and approved a second assignment. A coordinator delegated to a worker and a separate reviewer. The [two logs](../evidence/runs/clarify-live.json) total 21,679 reported tokens. All four prompt hashes reproduce. An additional Python check preserves case and trailing slashes while ignoring queries. The example earns no benchmark credit. None of the three cohorts used this new adaptive mode.

## Start and revisit local trials

Use **Eval lab → Local runs** on the local server. All projects on that server share this separate history. An active run continues after closing the browser. The browser does not start additional batches automatically.

The [recorded viewer](http://127.0.0.1:4177/viewer) also offers **New run**. That button simulates the Convention agent on eight services using precomputed HTTP outcomes. These new simulations have their own batches in browser storage. A warning appears if the browser can only keep them until reload. They do not call a model, write to the SQLite evidence or change any measured score.

| Choice | Scope |
| --- | --- |
| **Run calibration** | Uses no provider. Grade the same eight initial error sets in each of the three protocols. Confirm 4/8, 5/8 and 7/8. |
| **Set up a trial → Default team** | One selected service. The coordinator, worker and reviewer generate the initial submission. The team can use one more coding assignment for a disclosed failure. |
| **One worker** | Write alternate interpretations before the first review, then flip only the named flags. |
| **Also run direct Claude Code** | Add a separate episode on the same target with its own caps and account usage. |

The trial selector covers 50 services with three named choices per service. Subject to explicit approval, live trials use the locally signed-in Claude Code client, the Haiku alias, seed 42, no hints and the same 60,000-token threshold, 90 seconds and two reviews per episode. Each team assignment requests up to $0.40 through the client. One worker makes one assignment. The optional direct adapter requests up to $1.00. An unfinished call may be billed and meter reporting can lag. Review the prompt and limits before starting. A repeated service and seed reuse the same private target.

**Inspect** shows the submitted file, its fingerprint, what the agent learned, and all mismatches known to the grader. **Save viewer** downloads that batch as a separate offline HTML file. A live source with a reconstructable history also offers **Open as project**. The resulting project has its own decisions. The batch keeps its original score.

The server assigns a private directory under `.local/workspace/evaluations/` for each trial. The new records include `episodes.sqlite3`, `status.json`, the verified `details.json` and `viewer.html`. These records are excluded from the source kit.

**Stop** requests termination of an active experiment. A Linux supervisor watches a private pipe and shuts down the runner and its descendants if the server disappears. A restarted server waits for cleanup. Work already sent to a provider may still incur charges.

A partial result shows only committed episodes. An episode with no HTTP submission stays visible as unconfirmed. The workspace labels that arm **No submission**. Incomplete metering is flagged even if an earlier submission was graded. **Regrade saved episodes** on a partial or interrupted run reads the existing database without starting another client. No committed episode means no score. A fresh trial needs fresh approval.

![A new calibration saved in the local evaluation lab](images/local-runs.png)

## Reproduce and extend from a terminal

From the project directory, the following commands make no model calls. They require the Linux check environment in [Verification](VERIFY.md).

```sh
python3 -B eval/report.py
node tools/bundle.mjs
node test/veil-viewer.mjs
```

The report uses the recorded database and regenerates the score file, projections and viewer. Keep the bundled grader or point `VEIL_DIR` at the matching checkout. For a new calibration, choose a different database.

```sh
python3 -B eval/run_veil.py --calibrate --db .local/controls.sqlite3 --viewer .local/controls.html
```

**The following command spends provider usage.** It runs one fresh pair, including the direct baseline, outside the recorded evidence. Leave off `--paired` for the default team alone. Add `--policy alternatives` for the single-worker policy.

```sh
python3 -B eval/run_veil.py --live --paired --indices 0 --db .local/fresh.sqlite3 --viewer .local/fresh.html
```

To resume an interrupted batch, include the printed `--resume BATCH_ID` with identical arguments, code, clients and settings. Committed failures remain in the batch. To reopen the database without another provider call, omit `--live` and supply the same `--db` and `--viewer`. The fresh HTML contains that database's own results. The built-in Eval lab continues to show the shipped cohorts until deliberately rebuilt.
