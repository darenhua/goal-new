# Realizing Intent · delivery graph

This is a new project. The original three design documents are preserved in [source](source/). The [functional core](source/recursive_scientific_engineering_functional_core_v0.8.md) governs writes. [The product contract](source/recursive_scientific_engineering_spec_v0.8.md) governs the manual workspace. The [paper](source/Realizing-Intent.md) defines the assumptions behind quantitative predictions. The requested coding agents are a separate extension that proposes work under the same rules. Opening a manual workspace never dispatches a provider.

## Build dependencies

```mermaid
flowchart LR
  A["1 · Immutable records"] --> B["2 · Acceptance and integration"]
  A & B --> C["3 · Graphs and validity"]
  B & C --> D["4 · Manual examples"]
  B & C --> E["5 · Models and grading"]
  C & D --> F["6 · Browser editor"]
  B & C & F --> G["7 · Coding agents"]
  C & F & G --> H["8 · Review and reuse"]
  E & F & G --> I["9 · New evaluations"]
  D & H & I --> J["10 · Clean installation and replay"]
```

Each edge is a delivery prerequisite. The graph of a user's own Problems, the order of planned steps and the record of actual integrations are separate views.

| Work | Depends on | Demonstration |
| --- | --- | --- |
| 1. Record and revise | — | One pure transition, typed immutable references, receipts, idempotent retries and atomic local storage. |
| 2. Judge and integrate | 1 | A parent needs the actual returns and a separate integration check. Supersession, stale proof, conflicting revisions and challenges fail closed. |
| 3. Explore the graph | 1, 2 | Rebuild a past reduction, compare it to the actual contributions, trace causal attempts and explain stale work. |
| 4. Exercise A–D | 2, 3 | Saved command traces cover the counter, diagnosis, migration, reuse, local designs and plan deviations. Negative and generated cases protect the contracts. |
| 5. Calculate and evaluate | 2, 3 | Compare exact ordered-review predictions with the isolated veil grader. Keep model results and simulator controls distinct. |
| 6. Edit visually | 3, 4 | Author a project, descend, add intent, preview impacts, return results, judge an integration and reload. |
| 7. Bring in agents | 2, 3, 6 | Scope a planning, coding or review turn to a version, inspect the agent's actual work, and make an explicit human decision. Preserve late results without quietly applying them. |
| 8. Review changes | 3, 6, 7 | Compare saved requirements and exact outputs across versions. Trace one producer into multiple integrations. Export a handoff and read it from a connected coding chat. |
| 9. Run new evaluations | 5, 6, 7 | Review the trial conditions, authorize account usage, execute one local batch and reopen the persisted evidence without modifying the shipped benchmarks. |
| 10. Deliver | 4, 8, 9 | Browser and CLI agree, interactive evidence and examples travel with the source, local install works from a clean folder. |

Design precedents include the earlier BetterGoal choice and nested-plan views, Fullgoal's bounded demos, goal-cc's explicit roles and pinned evidence, and veil's distinction between a full grade and permitted feedback. This workspace owns its own state. Existing enrolled projects, accounts, histories and deployments are outside its write scope.
