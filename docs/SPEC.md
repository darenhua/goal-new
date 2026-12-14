# Scientific workspace and acceptance record

[Start here](../README.md) · [Build order](BUILD.md) · [Manual and agent use](OPERATIONS.md)

The [functional core](source/recursive_scientific_engineering_functional_core_v0.8.md) is the authority on writes. The [product specification](source/recursive_scientific_engineering_spec_v0.8.md) describes the experience. The [paper](source/Realizing-Intent.md) motivates the experiments and the [quantitative model](MATH.md). The three source documents are preserved verbatim in this directory.

## What changes the state

A **Problem** is a continuing obligation. Its formulation can change, but its output identity is stable across Ideas. An **Idea** is an alternative reduction. Its parts must work together. Its investigations can inform the next choice. **Artifacts** carry content and versioned design or step anchors. **Judgments** record observations, disputed claims and decisions. The human decides what counts as an improvement.

Each reference is an exact pair of identifier and positive revision, displayed as `name@revision`. At a chosen project version, separate pointers describe current revisions, selected Ideas, output heads, ownership, return destinations, retention and essential membership. The journal records changes to these pointers. An output's revision number counts candidate records. A rejected candidate can consume a revision number without ever becoming an accepted version.

The write entry point is `apply(state, command, expectedVersion, commandId)` in [core.mjs](../lib/core.mjs). It copies the command, checks an existing receipt before the version guard, derives all mutations, validates the resulting graphs and records one receipt or returns an error. A retry compares the complete canonical payload. The small receipt checksum is a convenience, never a signature. Source bundles and provider input fingerprints use SHA-256.

| Operation | Enforced boundary | UI path |
| --- | --- | --- |
| `init` | One root, initial formulation and Idea, distinct stable output. An optional imported baseline supplies bytes without an acceptance. | New project |
| `addIdea` | Alternative on the current Problem. Selection is separate. | Spatial → New Idea |
| `decompose` | New child under an existing parent, typed role, destination, retention and new revision of the selected reduction. | Spatial → Add child |
| `revise` | Expected current references and a reason. Formulations, controls, steps, anchors, membership, selection and routes have distinct checks. | Add intent, Spec & plan, Edit reduction, Ownership & return route |
| `openBet` | Pin hypothesis, procedure, checks, active graph, baseline, exact applicable inputs, origin and causal basis. | New Bet, Follow up, Corrective Bet |
| `recordOutcome` | One observation per Bet, optional candidate, exact Returns, evidence and actual steps. Candidate requirements include the consumed parts. | Results → Record outcome |
| `review` | Append a check verdict, feedback or reasoned decision. A corrected verdict has the same subject and check. | Judge check, Give feedback, Diagnose or resolve |
| `settleBet` | Validate approval and proof atomically. Acceptance and reverification move the head. An answered investigation, rejection, unresolved result or supersession leaves it alone. | Settle Bet |
| `returnResult` | An exact settled child result or finding, bound to its owner's current design or work destination. | Return result |

[Records](../lib/records.mjs), [ownership and controls](../lib/graph.mjs), [Bet rules](../lib/bets.mjs) and [validity](../lib/validity.mjs) contain the checks. [Views](../lib/views.mjs) exposes all requested read projections, including `inspect`, `history`, `spatial`, `temporal`, `compareIdeas`, `betRealization`, `results`, `impact`, `feedback` and `can`. `compareBets` joins actual contribution graphs. [Local persistence](../local/store.mjs) makes an atomic replacement after a successful write. Reviewed plan adoption uses a transaction of ordinary commands. A failing member prevents the entire save. Each individual command keeps its own receipt.

## Five relationships worth keeping distinct

| Question | Where to look | Rule |
| --- | --- | --- |
| Who owns this? | Essential, Local, All | A child has one owner. Trial, retention and admission are explicit. An essential child must be a retained part under an essential parent. |
| What must work together? | Spatial | One selected Idea per Problem. Alternatives retain their histories. AND parts and EVIDENCE questions have distinct roles. |
| Why did we try this? | Temporal | Initial, follow-up and independent attempts are explicit. Several attempts can share a predecessor. Citations record reasons without imposing current validity. |
| What actually shipped into this result? | Results → Planned and actual | Starting reduction and intended parent are plans. The recorded Returns lead back to the actual producing Bets. Earlier selections are reconstructed from the opening version. |
| What can I still rely on? | Add intent preview, version inspector, Feedback | Exact current requirements, accepted dependencies, relied-on judgments and open challenges control applicability. A prior baseline or an unselected Idea alone does not invalidate work. |

The work DAG lives in **Spec & plan**. Step prerequisites order intended work. A consumer can depend on a sibling's version with no corresponding change to ownership. Split, extra, changed and unrealized steps remain visible on the Results Sheet. A plan deviation does not force a replan.

### Tracing work through several versions

[Lineage](../lib/lineage.mjs) starts from the actual output changes of one Problem or all of its observed attempts. It follows each recorded Return to its exact producer, forming a directed acyclic graph. Multiple paths to the same Bet share one card. Identical materializations from different Bets remain separate. The earlier attempts listed beside a card explain how the producer evolved. Those attempts have their own Results Sheets.

For each committed consumer, the projection traverses accepted part edges to identify which results supported that version. An evidence edge ends that chain. Repeated use of the same finding never increments material reuse. A shared grandchild can support several integrations through one shared child. The per-Problem reuse count records repeated direct consumption of the same exact output. Neither measure estimates money saved or a quality increase.

![Exact contribution map](images/contributions.png)

[Project review](../lib/report.mjs) joins the two selected endpoint states with settlements in the interval and open feedback. The current project-wide assignment summary is separate. The report exposes final check statuses only with their binding information and never converts a provider recommendation into approval. The current selection is a view. Earlier committed versions continue to use their originally recorded Returns.

## Acceptance and repair

The acceptance guard checks the current formulation, selected Idea revision and baseline against the pinned Bet. It checks exact criterion references, every declared input and each required judgment with evidence. A decomposed improvement or reassessment must consume exactly one applicable accepted Return per part and pass its own integration check. A delivery for an obsolete destination must be reissued before new use. Changing the destination later preserves the historical consumer's actual inputs.

A challenge suspends reliance on the exact disputed ref and dependent proof. A corrective Bet may use a challenged old baseline as history. The user can revise that criterion, preserve unrelated anchors and verify unchanged content again. Reverification produces a fresh supported version but is excluded from the improvement count. An older result with valid proof can be used again without another Bet. A cited finding is history unless explicitly required. A reported mismatch stays open until a separate decision closes it.

![A requirement changes in the live example](images/correction.png)

## Four workflows exercised through the forms

The [browser walkthrough](../test/workflows.mjs) uses the visible controls with agent dispatch disabled. It executes small ES modules in disposable offline checks, enters their actual outputs in the evidence forms, records judgments and independently reads back the saved state. It reloads each completed project and uses the UI's export control. These are scripted operator actions through the manual interface. No independent human usability study has been conducted.

Each saved trace below is directly importable under **Projects & examples → Import JSON**. The separate named fixtures in [examples](../examples/) use stable IDs for simple command-level assertions.

| Workflow | Verified outcome | Browser export |
| --- | --- | --- |
| A. Direct | Add-one and reset both accepted. Second attempt follows the first and pins its head. One Problem, one Idea, no DAG. | [11 changes](../evidence/manual/A.json) |
| B. Nested | One parent Bet stays open while position produces `0 1 1`, name produces `Tea Tea Chai`, and stable ID produces `7 7 7`. The first two candidates are rejected. The integrated version produces `1 3` then `1 4`. | [40 changes](../evidence/manual/B.json) |
| C. Correction | Fork the old fixed-menu contract at v28. Observed `3 0` on rename. Challenge `key@1`. Identity, display and root become stale. Add migration, change identity, reverify display, reuse increment, integrate and close the issue. An unplanned regression case leaves the old plan intact. | [57 total changes](../evidence/manual/C.json) |
| D. Local design | Comparing screenshots and event rows yields a retained result under a Spec anchor. The updated experiment records `tap \| 0 \| 1` then `tap \| 1 \| 2`. The essential set stays at one. | [14 changes](../evidence/manual/D.json) |

The longer [nested witness](../examples/nested.json) covers the additional requirements in core §6.1. A barcode alternative was selected without an experiment. A falsified position hypothesis answered a real investigation. The first parent used identity's third attempt. The next parent used a new identity, migration and compatibility work, a reverified display and the original increment. An independent trial and a second successor remain recorded. The [plan example](../examples/replan.json) isolates split and extra steps and an explicit later revision.

### Shortcomings observed

- The first correction fixture had a private JavaScript key binding. Running it as a module exposed the missing export. The fixture now exports its key. Replaying a structurally valid journal cannot establish that code executes.
- A decomposed manual improvement takes many explicit actions. The reviewed plan editor reduces setup effort. Approvals and Returns still need separate review. A parent can record an incomplete outcome. Once recorded, that outcome cannot be amended, so missing proof may need a follow-up Bet.
- The reference picker displays exact IDs. Large projects can require scrolling and long opaque IDs make identification harder. Titles, causal links, scope filters and the step-by-step replay help navigate the examples. This release targets local, single-operator projects.
- A changed requirement only propagates over recorded dependencies. The system cannot discover an omitted semantic assumption or know that a passing test is enough. A user may need to challenge the claim and add the missing dependency explicitly.
- A historical fork contains scientific commands and embedded evidence. It cannot reconstruct private provider conversations. The original project's separate run history supplies the actual local job logs.

## Coding agents around the core

The [agent context builder](../agents/context.mjs) selects local intent, ancestors, visible child obligations, explicit file inputs, feedback, Returns and checks. [Run control](../agents/run.mjs) stores the role sequence, proposed files, selected turn, verification and elapsed usage. [Planning](../agents/plan.mjs) maps a reviewed proposal into the same commands as the forms. [Queue state](../lib/work.mjs) derives readiness from the current proof and open Bets. [Work blocks](../local/blocks.mjs) drive a bounded list of ready assignments.

These are extensions requested on top of the manual contract. The model can propose a design or candidate, point out a mismatch or review an observation. It has no write path to the reducer. The operator chooses the proposed changes, makes judgments and sends Returns. The two-shift demonstration and test fixtures supply scripted operator actions in isolated projects. Product approval is still open on the other recorded live examples.

The [adaptive coordinator](../agents/adaptive.mjs) chooses one action at a time within the reviewed assignment. Every invocation consumes a turn. An unanswered question lives in the run log. The [operator response](../lib/questions.mjs) becomes feedback on its exact subject. Further work requires its own preview and approval. [Browser tests](../test/adaptive-browser.mjs) cover asking before coding, changes to related intent, the choice to record unfinished work, saved answers and separate approval. [Controller tests](../test/adaptive.test.mjs) also reconstruct the four real prompts of the page counter and exercise stale and disallowed actions.

## Verification map

- [Core tests](../test/core.test.mjs) cover the §8 acceptance witnesses, invalid edits, generated histories, retries, challenges, exact Returns, cycle rejection and historical projections.
- [Lineage](../test/lineage.test.mjs) and [project report](../test/report.test.mjs) check exact shared producers, evidence paths, preliminary and rejected outcomes, reverified bytes, open feedback and the distinction between job logs and journal edits.
- [Agent tests](../test/agents.test.mjs) cover scoped contexts, role validation, verification, proposal selection, drift, partial work and file binding. [Patch tests](../test/changes.test.mjs) check text preservation against Git.
- [Local tests](../test/local.test.mjs) and [chat tests](../test/bridge.test.mjs) cover persistence, simultaneous edits, block limits, recovery and draft authority.
- [Browser checks](../test/browser.mjs) cover live and portable UI paths with fixture providers. [Saved run tests](../test/evaluation.test.mjs) bind real client evidence to exact outputs and rerun the isolated checks.
- [Quantitative checks](../test/math.test.mjs) and [finite policy tests](../test/feasibility.test.mjs) are separate from observed benchmark performance.

The Trust Log, trust calibration, remote publishing and automatic semantic validation are outside this release.
