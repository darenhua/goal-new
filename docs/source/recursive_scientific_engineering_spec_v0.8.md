# Recursive Scientific Engineering: Product Specification

**Product:** Recursive Scientific Engineering (RSE)  
**Status:** Proposed manual prototype, v0.8  
**Purpose:** Define a workspace for expressing an intention, managing its spatial and temporal recursion, and correcting its realization through feedback.

[Functional Core v0.8](recursive_scientific_engineering_functional_core_v0.8.md) defines the normative data model and legal operations. This replaces the earlier product scope for the first build. The theoretical foundation is *Intent Realization: Spatial and Temporal Recursion Under Incomplete Intent*.

## 1. Explain it to someone

### One sentence

RSE is a visual workspace for going deeper into the structure of an intention, moving backward and forward through its iterations, and correcting its realization through feedback.

### One minute

You describe a Problem and propose an Idea. If it is too difficult, you break the Idea into smaller Problems, each of which can have Ideas of its own. You make a Bet: a proposed improvement to a version, with a prediction and a way to judge it. You record the candidate, what happened, and whether it was sufficient. Accepted versions accumulate; failed attempts remain useful history. At every Problem you can move **down into its decomposition** or **back through its evolution**. These are the two dimensions of the same scientific process, not separate modes of work.

You can review any node. When something feels wrong, you locate the source of the mismatch, revise the relevant understanding or strategy, and make another Bet. The workspace shows which recorded dependencies are affected. You decide what to preserve, reverify, repair or decompose, then judge the integrated result. In this version, you perform every substantive operation yourself.

### A concrete example

A drink counter shows three Tea orders and one Coffee order. Swapping rows makes the counts follow the positions rather than the drinks. You leave feedback on the demonstration, trace the mismatch to the identity Problem, and revise its requirement to use stable IDs. Dependent storage and display work need reassessment; the increment rule remains usable. You record a corrected candidate, verify the swap and rename interactions, and accept a new integrated version.

## 2. Scope and intent

One person, one local software project, a small scientific data model, a legal mutation interface and a simple editor/viewer. The user manually creates all Problems, Ideas, artifacts, plans, Bets, observations, judgments and revisions. Work may happen in external tools; saved text, immutable file/commit references and observations are sufficient.

The first build does not invoke models or execute work. It has no managed actors, automated search or allocation, message transport, scheduling, account setup, marketplace installation, automatic trust qualification or Git/PR automation. Validation, persistence and derived views are the only automatic behavior required. The model supports arbitrary finite nesting without requiring a fully populated artifact bundle at every node.

## 3. The product thesis and its “magic”

RSE makes **the structure of intent and the consequences of revising it editable**. A Problem is not a disposable task; it is an obligation that can persist across many attempts.

1. **Progress is scoped.** One attainable iteration advances an open-ended intention.
2. **Spatial complexity is inspectable.** Alternative Ideas, complementary Problems and supporting investigations are explicit relationships, not merely an outline of tasks.
3. **Temporal progress is inspectable.** A Problem persists through attempts, changes of Idea and accepted versions. Each new Bet records its origin; compatible work and evidence survive changed hypotheses and plans.
4. **The essential tree stays small.** Retained local designs need not become enduring product responsibilities.
5. **Feedback travels.** A correction links to its source, a new Bet and the affected dependencies.
6. **Integration matters.** Local acceptance enables, but never substitutes for, judgment of the whole.

The payoff is being able to correct a complicated realization without losing the original intention or discarding compatible work.

## 4. Who it serves and what they do

The first user is a technical creator maintaining one software project. They personally perform the roles of researcher, designer, planner, implementer and reviewer. They can record results produced elsewhere without the workspace managing those producers.

A session ends in an accepted improvement, useful evidence or an explicit unresolved obligation. The next session resumes from that state.

## 5. The working environment

The workspace has one selected Problem and two complementary ways of navigating it. **Spatial and Temporal** are the primary views of a Problem; the Science Tree is the enduring overview of intent.

| Area | What the user does there |
| --- | --- |
| Science Tree | Navigate explicitly essential Problems; toggle local retained work or full history; choose a Problem to inspect. |
| Spatial view | Expand a Problem's alternative Ideas (OR), required parts (AND) and supporting investigations (EVIDENCE); select an Idea, inspect child Problems and their outputs, or compare two decompositions. |
| Temporal view | Traverse Bets, their causal predecessors, Idea selections, revised formulations and accepted output versions. Select a historical Bet to see the structure planned when it began and the child results actually used. |
| Node inspector | Edit the selected Problem, Idea, Spec or DAG; inspect requirements, actual output and applicable dependencies. |
| Review and Results Sheet | Compare predictions with observations, record judgments and feedback, and follow the causal chain to corrective Bets and the integrated result. |

All areas refer to the same records. Entering a child in the Spatial view opens that child's own Spatial and Temporal views. Selecting a historical Bet opens its pinned context, not the latest version of the Problem. Historical inspection is read-only; returning to the present permits editing or opening a new Bet. A collapsible outline with relationship labels, a list of historical events and side-by-side comparisons are sufficient; a graph canvas or timeline engine is not required.

## 6. How it works

### 6.1 Problems, Ideas and three uses of results

A Problem describes what needs to improve. An Idea proposes how. The scientific graph alternates between Problems and Ideas:

| Relation | Meaning | How the user consumes a result |
| --- | --- | --- |
| OR | Multiple alternative Ideas for the same Problem. | Select a hypothesis to pursue. An unselected Idea can remain available for a later Bet. |
| AND | The required child Problems induced by one Idea. | Solve each required part, integrate compatible results, and judge the integrated parent. |
| EVIDENCE | Investigations induced by an Idea. | Synthesize findings into revised understanding, a new Idea, a plan or a better experiment. |

An AND relation is one group of required obligations, not a menu. Its final logical operation is integration followed by judgment of the whole; incremental integration may happen earlier. EVIDENCE is not another required part: an investigation may succeed by disproving its hypothesis, without adding anything to the product. These relationship types are stored explicitly. Selecting a different Idea changes the active reduction, not the identity of the Problem.

A child returns its result to a declared governing Spec element or plan step. A return never writes the parent's artifact by itself. The parent explicitly records which returned versions were used. A directly solvable Idea need not induce any children.

### 6.2 Spatial and temporal recursion

The two dimensions come directly from *Intent Realization: Spatial and Temporal Recursion Under Incomplete Intent*.

**Spatial recursion — what must work together?** A selected Idea reduces a Problem into child Problems; each child can select an Idea and reduce it again. The same editor, Bet and acceptance rules apply at every depth. The Spatial view distinguishes the current selected reduction from its alternatives and evidence branches. Its ownership tree is not an execution DAG.

**Temporal recursion — what should change after trying it?** At the same enduring Problem, you attempt a Bet, observe a candidate, judge it and revise the formulation, Idea, decomposition, procedure or experiment. Another Bet references the earlier attempt that motivated it, or is explicitly an independent trial. Multiple follow-up Bets can branch from one earlier Bet. Rejected attempts and changed Idea selections remain inspectable; only accepted improvements advance material progress. A re-verification can renew applicability without claiming improvement.

**Their composition is the unit of progress.** One parent Bet may be realized by many Bets across its children. A child may fail twice and succeed on a third attempt while the parent is still pursuing one improvement. Its accepted Return identifies the exact child Bet and output version. The parent records those results, integrates them and obtains its own judgment. A later parent Bet may reuse an earlier child's compatible result, revise another child, or induce a new one.

A Bet pins the spatial reduction and starting versions when opened. Its eventual Results Sheet records the actual child Returns and evidence consumed. Comparing these two views distinguishes what was planned, what happened and what was reused. A revised decomposition belongs to a new Idea revision; if it supersedes the reduction of an open Bet, create a replacement Bet rather than rewriting the original experiment. Changes inside a child that leave the parent's own pins applicable need not restart that parent Bet.

### 6.3 The Science Tree and the artifact tree

The Science Tree shows the root and explicitly essential Problems, whose enduring boundaries the user controls. The local/artifact tree also shows retained modules, designs and their nested work. The full scientific history includes trials, alternative Ideas and rejected attempts. All views share IDs. These three projections control **which work is shown**; Spatial and Temporal control **how the selected work is explored**.

A design for a Spec, DAG or Results Sheet can itself become a local Problem with its own artifacts and Bets. Its accepted output may be consumed by the parent without promoting that design to the Science Tree. Retention and essential admission are separate. The user performs both manually in this build. A revision may introduce, retain or remove local obligations while the essential tree remains unchanged.

### 6.4 Bets and Results Sheets

A Bet records a baseline, selected Idea revision, applicable criteria, predicted result, planned observation, originating attempt or independent-trial reason, and starting graph version. The Results Sheet is the planned-versus-observed view of that Bet. It includes exact used child Returns, candidate, observations, judgments and settlement. A rejected candidate does not advance the accepted head; a successful investigation may still falsify an Idea. New attempts do not erase earlier evidence.

### 6.5 Feedback and selective revision

Feedback targets an exact reviewed version. A suggestion invites investigation; an explicit challenge can suspend reliance on a disputed claim. You record a diagnosis and shape a corrective Bet linked to the feedback, prior attempts and any findings that motivated it. Revision marks declared dependent work for reconsideration, not the entire descendant tree. You may reuse, reverify, repair or replan. A Spec revision does not inherently require a DAG revision. The result of a correction is traced back to the feedback, or remains openly unresolved.

The user can trace a mismatch from a parent result to a consumed child result, inspect the child's temporal history, revise the responsible Problem or Idea, and then return to the parent's new integration. This is evidence-driven correction, not numerical backpropagation: the system shows declared dependencies and causal links; the user supplies the diagnosis and all decisions.

## 7. Capability specification

### 7.1 Create and navigate

Create a root with an initial baseline or empty output. Add Ideas, select an Idea, add complementary or evidence children. Switch among essential, local and history projections. Navigate Spatial and Temporal at every Problem. Record each Idea selection with a reason, including selections never followed by execution. Compare two Idea revisions by added, retained and removed children, and changes between part and evidence roles. Explicitly retain or admit eligible local work without copying its records.

### 7.2 Edit scientific artifacts

Each Problem has one stable output. Specs and DAGs are optional, versioned controls; Results Sheets project Bet records and may link authored documents. A Spec describes intent, criteria, assumptions and design. A DAG describes work order and dependencies. For software, a step may denote an intended commit or PR. The actual changes can be linked back to planned steps; unplanned changes and redlines are visible deviations, not automatic failures.

### 7.3 Make and judge a Bet

Pin the baseline, hypothesis, criteria, relevant input versions and originating Bet (or explicit independent-trial reason). Record a candidate or unsuccessful outcome, exact consumed Returns, evidence and exact check judgments. Explicitly accept, reject, complete an investigation or leave unresolved. Only explicit acceptance advances the output head; re-verification may renew its validity without claiming a material improvement.

### 7.4 Review any node

Leave feedback on a Problem, Idea, artifact, criterion, plan step, Bet or Judgment. Inspect the source and consumers; record the suspected mismatch and corrective Bet. See changed references, stale acceptance and unaffected work. Record reuse against current requirements; do not silently copy old verdicts to new versions.

### 7.5 Return and integrate

Return a child result to its declared destination. Record the exact child Bet and output revisions used by a parent candidate, including reused results from earlier attempts. Review the integrated output against its own criteria. Evidence returns can inform a revised Idea or experiment without counting as required parts. Repeat the same operations at any depth.

### 7.6 Persist and inspect history

Reload the same project, selections, versions, evidence and unresolved feedback. Reconstruct the selected reduction at an earlier Bet or recorded change, even when current children, routes or selections have changed. Follow actual integration provenance recursively through the returned child Bets. Archive or supersede rather than destructively delete referenced history. Distinguish planned, observed, accepted historically and currently applicable.

## 8. Extended capabilities

None are required for the first build. The manual operations establish the domain boundary for later extensions. The original Trust Log remains a future control artifact; the first version records judgments and their corrections without a trust or qualification model.

## 9. A representative authoring workflow

1. **Frame:** describe the desired improvement and current baseline.
2. **Propose:** select an Idea; decompose only where useful.
3. **Design the Bet:** record the expected result and observation, pin the selected reduction and identify the attempt or finding that motivates this one.
4. **Try:** do the work, attach the candidate and actual evidence.
5. **Judge:** record the outcome; return and integrate exact child results. Inspect their temporal histories if needed.
6. **Review:** leave feedback at any node and diagnose its source.
7. **Revise:** make a new causally linked Bet, compare the old and new decompositions, reconcile affected work and judge the next integrated version.

## 10. Four examples that reveal the product

### A. Direct iteration

Create a counter Problem, one Idea and a Bet. Record the implementation and passing increment test, then accept. A second Bet references the first and improves reset behavior. Its baseline is the first accepted output. The Temporal view shows both experiments and output versions. No plan graph or child Problem is necessary.

### B. Spatial recursion

Decompose the application into identity, display and increment. Open a parent Bet. Inside identity, select position-based identity, observe a failure, select name-based identity and fail again, then select stable identity and accept. Each follow-up Bet names the earlier one. The parent consumes the accepted identity Return along with the other required results and judges the integrated application. The parent Temporal view shows one accepted Bet; identity shows three attempts. Local passes alone cannot advance the parent.

### C. Feedback-driven revision

In a separate correction trace, start with an accepted root demo that counted by name under its old specification. Leave feedback that renaming loses counts. Diagnose the identity criterion and revise it. Select a different identity Idea that induces a new key-migration child; preserve the unaffected increment result. Reconcile display, collect the new identity Return and judge the corrected integrated parent. Compare the spatial graphs before and after feedback; the earlier parent Bet still shows the original decomposition and the actual versions it consumed. The new parent Bet and identity Bets link to the corrective feedback; the earlier increment result is shared, not duplicated.

### D. Local artifact compounding

The parent needs a better verification design. Create a local child Problem to compare two evidence formats, retain its useful output, and return it to the governing Spec element. Update the parent experiment design. The essential tree does not grow.

## 11. Conceptual model

| Entity | Responsibility |
| --- | --- |
| Problem | Stable improvement obligation and current formulation. |
| Idea | Hypothesis or reduction of a Problem. |
| Artifact | Materialized output or control, with immutable revisions and provenance. |
| Judgment | Evaluation, feedback or explicit disposition. |
| Bet | One scientific attempt, with pinned inputs, predicted and observed results. |
| Return | Delivery of a child result to a declared parent destination. |
| Dependency | Requirement on an exact applicable version. |

The first four are scientific primitives. The remaining records support the operations. Idea revisions carry AND/EVIDENCE membership and each Idea refers to its OR Problem. Bets carry temporal lineage and starting context; Returns establish actual composition. Persist the changes to selection, bindings and membership alongside the existing version history. The Science Tree, artifact tree, Spatial view, Temporal view, realization DAG, validity graph and Results Sheet are projections of one store, not competing data stores.

## 12. Experience requirements

### Essential qualities

Creating a direct Bet should be inexpensive. Navigating down into complexity and back through evolution should be equally natural. It must be obvious which Idea and version are being reviewed, whether a relationship means OR, AND or EVIDENCE, why a result is stale, which work was reused, and which work is unaffected. The same operations work at the root or a deeply nested node. Unknowns and incomplete evidence remain visible.

### Acceptance scenarios

| Scenario | Acceptance criterion |
| --- | --- |
| Direct work | Accept an improvement without a full artifact bundle or children. |
| Spatial recursion | Create at least three levels; inspect OR alternatives, AND parts and EVIDENCE children at each level. Change the selected Idea without erasing alternatives. |
| Temporal recursion | Reject, revise and retry; follow explicit predecessor links, inspect independent branches, and see the committed head advance only when accepted. |
| Nested iterations | One parent Bet consumes a child result produced after several child Bets. Inspect the actual returned Bet and all its prior attempts from the parent. |
| Evolving reduction | A follow-up Bet changes child membership; compare old and new graphs and see reused results. Historical selections, including an unexecuted Idea, remain inspectable after reload. |
| Review and correction | Give feedback on root and deep nodes; link diagnoses and corrective Bets. |
| Selective impact | Revise a criterion; dependent work is stale and unrelated work remains applicable. |
| Integration | Require exact child returns and a separate parent review. |
| Local growth | Retain a design child without changing essential membership. |
| Deviation | Record an extra commit without rewriting the old plan or forcing replanning. |
| Persistence | Reload the same state and unresolved corrections. |

### Delivery priorities

**Foundational:** pure core and fixture traces for A–D, including historical graph reconstruction and exact return lineage. **Usable:** tree, Spatial and Temporal views, inspector, Results Sheet and feedback editor, with local save/reload. **Finish:** perform the four workflows manually with a small software example and record shortcomings. No agent integration is a delivery milestone.

## 13. Implementation decisions and boundaries

The companion core is normative. Use a single local store and a deterministic reducer shared by forms or CLI. Artifacts reference external materializations without operating on their repositories. The first UI can be a local browser application with lists and forms. No separate backend services or execution system are required.

**Definition of done:** a person can manually inhabit the mathematical model of scientific iteration and recursive problem reduction using actual persisted data. At any Problem, they can navigate its spatial structure, trace its temporal evolution, and see how multiple lower-level iterations establish one higher-level improvement, including correction and selective reintegration.
