# Recursive Scientific Engineering: Functional Core v0.8

**Status:** Proposed normative contract for the manual prototype. Not implemented or verified.  
**Companion:** [Product Specification v0.8](recursive_scientific_engineering_spec_v0.8.md).

The user performs all scientific work through explicit data operations. The core records it, enforces structural invariants and derives views. It neither executes experiments nor chooses actions. No agent, policy, search algorithm, transport, resource scheduler or external integration is required.

## 1. Scientific semantics

In *Intent Realization: Spatial and Temporal Recursion Under Incomplete Intent*, an episode starts from a version x and seeks a meaningful improvement y in an admissible set S(x). The current specification φ approximates S(x); feedback may change either. A **Bet** is one bounded scientific attempt under a recorded specification: proposed Idea, prediction, procedure, observations and judgment.

An enduring **Problem** is distinct from one Bet. Many attempts may advance its output once. Spatial and temporal recursion are first-class persisted relations, not execution mechanisms. Both operate at every depth. An unsuccessful attempt may yield knowledge without advancing the output.

### 1.1 Spatial recursion: problem reduction

At a recorded state version t, let Pₜ be the Problems and Hₜ their Idea revisions (one current revision per Idea as of t). The scientific relation graph is Gₜ = (Pₜ ∪ Hₜ, ORₜ, ANDₜ, EVIDENCEₜ). For a Problem p, each Idea h with h.problem = p is an OR alternative. An Idea revision h carries a required part set A(h) and a supporting investigation set E(h). The selected Idea per Problem determines the active reduction. Ownership is a separate rooted tree. Historical or unselected Ideas remain inspectable; a child may be used by more than one Idea of its owning Problem without copying it.

The same reduction is available recursively at every child. A direct realization is the base case. An AND group is a conjunction of required child results plus their integration; the parent is judged after integration, not by counting passing children. EVIDENCE returns update understanding and do not satisfy required parts.

Three uses of results:

| Relation | Representation | Consumption |
| --- | --- | --- |
| OR | Alternative Ideas of one Problem | Select a hypothesis. |
| AND | Required child Problems of an Idea | Integrate compatible child outputs, then judge the parent. |
| EVIDENCE | Supporting child Problems | Use observations to revise understanding or experiments. |

For child acceptable sets Sᵢ, compatibility Γ and integration I, sound reduction requires Γ ∩ ∏Sᵢ ⊆ {u ∈ dom I : I(u) ∈ S}. The core records the child bindings, the actual tuple of consumed results, and the parent judgment; it cannot prove that a human-authored reduction is sound or that the recorded specification equals actual intent. Acceptance is a recorded, contract-relative claim, not an oracle for quality.

### 1.2 Temporal recursion: revised attempts at the same Problem

At a Problem p, a Bet β pins the current formulation φ, selected Idea h and committed output baseline x (possibly empty), predicts an observation and records an experiment. Its outcome and settlement record the candidate y, evidence and verdict. A subsequent Bet may revise φ, h, the decomposition, the procedure or the observation contract. The earlier Bet remains immutable.

An explicit predecessor link relates a follow-up Bet to an earlier Bet of the same Problem. Later independent trials have an explicit reason rather than a fabricated causal edge. The predecessor relation is acyclic and may branch; append order alone does not imply causation. Feedback, returned findings and recorded decisions can additionally be cited as causal basis across Problems. They are provenance unless declared as validity needs.

There are two distinct temporal orders: the history of attempts (including failures, alternatives and investigations) and the linear sequence of committed output versions. Only an accepted improvement asserts meaningful progress relative to its baseline; a reassessment can renew applicability without changing content. A rejected attempt can change knowledge and future decomposition without changing the committed output.

### 1.3 Composition of spatial and temporal recursion

One Bet at p can be supported by many Bets at its children. For a decomposed parent Bet β, its pinned Idea defines the AND obligations. Its actual outcome cites an exact Return rᵢ for each required child pᵢ; each rᵢ identifies the producing child Bet βᵢ and accepted result xᵢ. The user records an integrated candidate y from those results, and judges y against β's parent contract. Thus βᵢ can have its own preceding attempts and nested child returns while β represents one attempted parent improvement. A child result may be reused in multiple parent Bets when still applicable.

The opening graph version is the planned spatial context. Actual return bindings are the realized derivation, which may draw on child work before or after that opening. These two are not interchangeable. A revision of the parent's pinned Idea requires a new Bet for the changed reduction; changing a child's own Idea does not by itself change the parent's reduction. Historical selection is never inferred from today's selected Idea. The core records these relationships and their invariants; it does not select, solve or integrate anything automatically.

## 2. One graph, two dimensions, three scope projections

Preserve four primitives: **Problem, Idea, Artifact, Judgment**. A Bet, Anchor and Return are supporting records. Every Problem owns one stable output Artifact. It can lazily acquire a Spec and DAG. Results Sheets are derived from Bets, outcomes and judgments, and may link authored documents. A Problem's output can be code, a module, a design, a plan or an evidence design; content kind does not change the rules.

Simplification from v0.6: one stable bundle per enduring Problem rather than per alternative Idea. Trying an Idea does not duplicate controls. Trust Log and qualification are outside this build. Direct work requires no full bundle.

Every non-root Problem has one owning parent and a declared return destination. One or more Ideas of that parent can bind it as a part or investigation; an unselected or retained child need not belong to the active reduction. A child can survive replacement of an Idea; reuse in other scopes is a dependency, not reparenting. Ownership, selected reduction, validity dependencies and provenance are different relations.

| Projection | Contents |
| --- | --- |
| Essential Science Tree | Root and explicitly essential required children. The user controls membership. |
| Local/artifact tree | Retained Problems and their artifacts, nested modules and control-design work. |
| Scientific history | All Ideas, Problems, Bets, outcomes, evidence and revisions, including trials and superseded work. |

These are scope projections of one store, not independent trees to synchronize. They choose what is visible, not the meaning of a relationship. Spatial and Temporal are navigational dimensions within any scope. Retention and essential admission are distinct explicit mutations. For the first build, essential admission requires a retained part under an essential parent. Selecting an Idea cannot silently drop an essential direct child; demote explicitly first. Retained children may have arbitrary finite depth. Artifacts may grow without increasing essential membership. All growth is manual here.

### 2.1 Required read projections

| View | Derived from | Meaning |
| --- | --- | --- |
| Spatial (current or historical) | Problem ownership, Idea revisions, selected Idea refs, part/investigation lists, retention and membership at the selected state version | Selected AND-OR-EVIDENCE reduction, with alternatives and local work available on expansion. |
| Temporal (per Problem) | Bet origins, causal basis, recorded selection/revision changes, settlements and output head changes | Attempts in commit order with explicit predecessor edges, and separately the accepted version lineage. |
| Bet realization | Pinned starting context plus exact outcome Returns, producing child Bets and evidence | Compare planned reduction with the actual contribution graph. Expand reused results by ref rather than copying their histories. |
| DAG | Plan step anchors and `after` edges | Intended build order, not Problem ownership or Bet history. |
| Validity | `Need` edges and acceptance/Return bindings | Applicable work and consumers affected by a revision or challenge. |

The last two graphs may differ from both spatial and temporal structure. For example, a sibling can consume another sibling's accepted output without becoming its child. All five projections are deterministic reads of the same records. Show a historical projection without substituting current refs. No graph engine or separate persistence layer is required.

## 3. Data contract

TypeScript notation describes logical data, not a mandated storage layout. Each versioned identity has immutable revisions and one current pointer; append-only records use revision 1. `Ref` always resolves an exact historical record. A Problem ID denotes its enduring identity; a Ref with that ID denotes a specific Formulation revision, not a mutable binding. Other logical IDs are globally unique. Validate reference types. Current pointers, selection and essential membership are stored explicitly; other status is derived.

```ts
type ID = string
type Ref = { id: ID; rev: number }
type StateVersion = number
type Need = { ref: Ref; head: 'current' | 'accepted' }
type Content = { text?: string; snapshot?: string; uri?: string }
type Route = { kind: 'design' | 'work'; anchor: ID }

type Problem = {                 // enduring identity and bindings
  id: ID; parent?: ID; returnTo?: Route
  output: ID; spec?: ID; dag?: ID
  retention: 'trial' | 'retained' | 'archived'
}
type Formulation = {             // versioned under Problem ID
  id: ID; rev: number; title: string; objective: string
  criteria: ID[]                 // required criterion anchors
}
type Idea = {
  id: ID; rev: number; problem: ID; hypothesis: string
  parts: ID[]; investigations: ID[]
}
type Artifact = {
  id: ID; rev: number; owner: ID; role: 'output' | 'spec' | 'dag'
  producer?: Ref; represents: ID[]; content: Content
  anchors: Ref[]; needs: Need[]
}
type Anchor = {
  id: ID; rev: number; owner: ID; artifact?: ID
  kind: 'criterion' | 'design' | 'step'; text: string
  needs: Need[]
  after?: ID[]; unit?: 'commit' | 'pr' | 'document' | 'other'
}
type Evidence = { id: ID; description: string; content: Content }
type Check = {
  id: ID; criterion?: Ref; expectation: string; method: string
}
type BetOrigin =
  | { kind: 'initial' }
  | { kind: 'follow-up'; priorBet: ID; reason: string }
  | { kind: 'independent'; reason: string }
type Bet = {
  id: ID; problem: Ref; idea: Ref; baseline: Ref | null
  openedAt: StateVersion; origin: BetOrigin
  basis: Ref[]                   // explicit causal provenance
  forParentBet?: ID              // intended contribution, not consumption
  purpose: 'improvement' | 'reassessment' | 'investigation'
  hypothesis: string; procedure: string; checks: Check[]
  inputs: Need[]; plannedSteps: Ref[]; feedback: ID[]
  allowance?: { work?: number; reviews?: number }
}
type Outcome = {
  id: ID; bet: ID; candidate?: Ref; observation: string; evidence: ID[]
  usedReturns: ID[]; actualSteps: ActualStep[]
  spent?: { work?: number; reviews?: number }
}
type ActualStep = { planned?: Ref; realized: Content; note?: string }
type Judgment =
  | { id: ID; kind: 'feedback'; subject: Ref; text: string;
      challenge?: Ref }
  | { id: ID; kind: 'check'; bet: ID; candidate: Ref | null;
      check: ID; verdict: 'pass' | 'fail' | 'uncertain';
      evidence: ID[]; reason: string; supersedes?: ID }
  | { id: ID; kind: 'decision'; subject: Ref; reason: string;
      feedback?: ID; source?: Ref; correctiveBets?: ID[];
      disposition?: 'investigate' | 'correct' | 'dismiss' | 'resolved';
      resolution?: Ref }
type Return = {
  id: ID; child: ID; bet: ID; destination: Ref
  use: 'part' | 'evidence'; result?: Ref; evidence: ID[];
  outcome: 'accepted' | 'finding' | 'unresolved'
}
type Settlement = {
  id: ID; bet: ID; reason: string; judgments: ID[]
  disposition: 'accept' | 'reverify' | 'complete-investigation'
             | 'reject' | 'unresolved' | 'supersede'
}

// Journal metadata, not a new scientific primitive or a public write API.
type ProjectionKey =
  | { kind: 'problem-binding'; id: ID }
  | { kind: 'current'; id: ID }
  | { kind: 'selection'; problem: ID }
  | { kind: 'committed-output'; problem: ID }
  | { kind: 'essential'; problem: ID }
  | { kind: 'settlement'; bet: ID }
type ProjectionChange = {
  key: ProjectionKey
  before: Problem | Ref | boolean | null
  after: Problem | Ref | boolean | null
}
type CommitReceipt = {
  version: StateVersion; commandId: ID; digest: string
  operation: string; reason?: string; basis: Ref[]
  created: Ref[]; changes: ProjectionChange[]
}
```

State consists of these records, current formulation/Idea/control/anchor refs, selected Idea ref per Problem, committed output heads, essential set, Bet settlements and commit receipts. Problem bindings are distinct from its formulation revision; adding a control need not invalidate a previously accepted output. Parent identity and output identity are stable; the editable binding fields (controls, route, retention) have recorded history. Initial output is either empty or an explicitly imported baseline (not an earned acceptance).

**Historical state.** Every successful mutation appends one receipt with increasing `version`, newly created immutable refs, and the before/after values of changed projection keys. For `problem-binding`, the values are complete binding records; for `essential`, booleans; for current/selection/head/settlement, exact refs or null. A `current` key covers a Formulation, Idea, control or anchor; the output head has its separate `committed-output` key. A binding creation is recorded as a null-to-record change; its Formulation has its own created Ref. Reject values of the wrong kind. Use null for an absent pointer. Only the reducer produces these deltas, not clients. For graph reconstruction start from the empty projection, apply these recorded changes through version t, and use only records created by that point. Preserve prior binding values and removed anchors; historical lookup must not consult today's mutable bindings or current pointers. This extends the existing idempotency receipt, not a second database or full event-sourcing system. Store current pointers for cheap normal reads; historical reconstruction can scan the small local journal.

**Idea selection.** Selection points to an exact Idea revision belonging to the Problem. Every selection change, including advancing the selected Idea to a new revision, is recorded with its previous and next ref, reason and any cited basis. Selecting an existing alternative or revising the current Idea does not create another output identity. Creating an unselected alternative does not select it. Keep a selected ref at the current revision of that Idea; revising an unselected Idea leaves the active selection unchanged. Selection history remains even if no Bet was opened. The initial selection is part of `init` or `decompose`.

**Reduction comparison.** For two revisions of Ideas belonging to the same Problem, compare `parts` and `investigations` by stable child ID: added, retained, removed and changed role. This compares authored structure, not semantic compatibility or work validity. An earlier reduction remains reconstructable through its exact ref and graph version.

**Artifacts and anchors.** Controls have editable current versions. Outputs have candidate versions and a committed head advanced only by acceptance. An anchor is separately versioned and belongs to its Problem; a control revision lists its anchor refs. An inline criterion permits direct work without a Spec. A formulation lists required criterion IDs. Design anchors belong to the Spec; steps belong to a DAG. A step's `after` IDs must name steps in that DAG and form an acyclic relation. Unchanged anchors keep their revisions when surrounding text changes. Remove by omitting in the new revision; never erase history. A parent creates a design anchor or step before assigning a child to it.

**Control design.** A manual control edit is an authored revision, not proof of a better design. When a control requires scientific investigation, create a local child Problem whose output is that design; accept and return it, then explicitly edit the governing parent control. This avoids a separate acceptance engine for controls or an infinite Spec-of-Specs hierarchy.

**Bet and outcome.** A Bet is immutable and pins its formulation, selected Idea, output baseline, chosen inputs and checks. `openedAt` is assigned by the reducer to the commit version that opened the Bet; the pinned starting reduction is obtained by the Spatial projection at that version. Every improvement or reassessment Bet covers all required current criteria with at least one check each; direct work has at least one criterion. Investigation checks can instead establish whether a question was answered.

**Temporal lineage.** The first Bet for a Problem has origin `initial`; every later Bet has either `follow-up` with a reason and a prior Bet of that same Problem, or `independent` with a reason. A predecessor must already exist. Multiple successors may reference the same predecessor; there is no forced chain or single-open-Bet rule. A later Bet's baseline is the current committed output, not automatically the preceding Bet's candidate. A corrective Bet cites the feedback and any diagnosis or findings used in `basis`; when a finding or revision motivates work, record it explicitly. The user supplies the causal judgment; the core validates references and chronology, not the truth of the explanation. An optional `forParentBet` must refer to an already-open Bet of the owning parent whose pinned Idea includes this child. It records intended contribution only and does not give the parent an accepted result.

**Actual composition.** A parent may open a Bet before children complete. At `recordOutcome`, `usedReturns` lists distinct exact Return IDs actually consumed. A part Return must identify a child in the pinned Idea's `parts`; an evidence Return must identify a child in `investigations`. A successful decomposed improvement or reassessment must bind exactly one accepted part Return for every required child, while failed or incomplete outcomes may bind fewer. For every consumed part, the candidate must declare an `accepted` Need on that exact result. The Return identifies its producing child Bet and result; recursively following those refs reconstructs the actual integration derivation even if the current child Idea has changed. Evidence used for a new understanding or plan is cited as a basis ref on the revision or Bet; evidence consumed in the experiment can also appear in `usedReturns`. Do not treat an evidence Return as acceptance of a required part. A returned finding not cited by a consumer is available history, not proof that it changed the consumer.

Each Bet has at most one outcome and one terminal disposition. Further attempts use new Bets. Work/review counts are optional recorded quantities, not enforced execution budgets. Evidence content must be copied text or an immutable snapshot/ref; mutable links alone do not establish exact observations.

## 4. Validity and revision impact

A `current` need requires the exact current revision of that identity (e.g. a criterion anchor or formulation). An `accepted` need requires the exact committed output ref of an applicable accepted improvement or reassessment. An imported baseline is not enough for an accepted need. A historical ref can always be inspected even when it no longer satisfies a current need.

An accepted output's validity depends on its recorded acceptance, required current formulation and criterion pins, effective passing judgments and declared input needs (including actual accepted child versions). Its own baseline and producing Idea are historical provenance, not automatic current requirements. A new Idea or plan may leave earlier accepted work applicable. Declare additional needed current assumptions explicitly. A changed formulation or required criterion, unlike merely selecting another Idea, makes the old acceptance stale. A revision of an unrelated anchor does not stale a consumer that pins only unchanged anchors.

Validity dependencies must be acyclic over active logical identities. Derive affected consumers by reverse traversal of declared needs and required acceptance bindings. A stale or challenged prerequisite makes reliance unavailable transitively. Containment, OR/AND/EVIDENCE membership alone, chronological predecessor, intended `forParentBet`, baseline and provenance alone are not validity edges. The consumed part results of an accepted parent are required validity inputs. A recorded evidence source becomes a validity need only if explicitly required. A change to a control does not invalidate its entire descendant tree. Undeclared dependencies cannot be found automatically; the user may add them or challenge the affected result.

**Feedback.** A suggestion targets an exact subject without changing validity. An explicit challenge names the particular version or check judgment disputed; while that challenge remains open, reliance on it and its consumers is suspended. Feedback may be recorded against any historical node, Bet or judgment; a challenge must identify the relevant exact ref rather than guess from proximity in the tree. The user may still develop and review repairs. Replacing the challenged ref does not automatically resolve the original feedback. Dismissal or resolution is a separate reasoned decision. An old challenged baseline does not prevent assessing a replacement.

**Reuse.** Preserve old results and evidence. If a consumer is stale, the user can make a new candidate with unchanged bytes but updated dependency pins and applicable checks. Evidence may be cited again with an explicit reason; an old check pass is never reassigned to a new subject. Reapproval of unchanged work is a reassessment, not a claimed meaningful improvement: open a reassessment Bet and use `reverify` when the output content is unchanged. It establishes a new applicable version but does not count as product progress.

**Deviation.** Compare `plannedSteps` with actual step links. Show extra, changed, split and unrealized work. Red is divergence from the plan, not a failed review. Step text revisions provide procedure redlines. A plan is never automatically rewritten because execution differs.

## 5. Legal operations

Every write is an explicit human command. The operations below are typed CRUD actions, not an orchestration interface. `revise` variants change current records and append revisions; none permits arbitrary overwriting of history.

| Operation | Preconditions and effects |
| --- | --- |
| `init` | Empty store. Create root, formulation with criterion, output, initial Idea and essential membership. Record an optional imported baseline. |
| `addIdea` | Nonarchived Problem. Create alternative without changing output or selection. |
| `decompose` | Selected parent Idea, current destination anchor, new child objective/criteria, initial Idea and part/evidence relation. Record reason and any basis. Atomically create child and output, select its initial Idea, and revise the selected parent Idea binding. Local by default. |
| `revise` | Expected current refs and explicit reason; cite basis refs when motivated by recorded evidence/feedback. Edit formulation, Idea, selection, control/anchors, retention, essential membership or return route within existing parent. Atomically validate the resulting graph and record pointer/binding changes. No accepted output mutation. |
| `openBet` | Current formulation and selected Idea; current baseline, nonempty checks and applicable declared inputs. Validate origin, causal basis, feedback and optional parent Bet. Pin graph version and store prediction and method. |
| `recordOutcome` | Open Bet with no previous outcome. Attach actual evidence, optional candidate version of owned output, consumed Returns matched to the pinned Idea, and actual steps. Candidate records exact input needs. Incomplete and late/stale outcomes may be retained but not accepted without satisfying current guards. |
| `review` | Append feedback, check judgment or decision. Check names the exact Bet, candidate (or explicit null), check ID and evidence. Superseding a verdict requires the same subject/check and a reason. |
| `settleBet` | Open Bet with recorded outcome. Explicit `accept`, `reverify`, `complete-investigation`, `reject`, `unresolved` or `supersede`. First two use guard below; investigation closes with applicable passing investigation checks without advancing output. Others preserve committed head. |
| `returnResult` | Settled child Bet with declared route. Record exact current destination ref and output/evidence. An accepted part return requires a currently applicable accepted output; an evidence return may report a finding from a failed hypothesis. Unresolved returns cannot satisfy required parts. The destination must belong to the owning parent: a design anchor for a design route, a step for a work route. If the destination has changed, explicitly return the still-applicable result again to the new revision before relying on it in a new integration. No parent write. |

Additional reads (signatures describe returned semantics, not required HTTP endpoints): `get(ref)`, `inspect(id)`, `tree(view, at?)`, `spatial(problem, at?)`, `temporal(problem)`, `compareIdeas(oldRef, newRef)`, `betRealization(bet)`, `history(id)`, `results(bet)`, `impact(ref)`, `feedback(subject)`, `can(command)`.

- `spatial` returns alternatives with their revisions, selection, and typed child relations as of `at` (default current). Recursively expand the selected children; nonselected Ideas can be inspected without changing selection. Full history includes archived branches; the active projection excludes them.
- `temporal` returns ordered selections, revisions, Bets, outcomes and settlements for the Problem, origin edges, cited basis refs, committed head transitions, and actual child contribution links. Historical entries retain exact refs; current applicability is labeled separately.
- `betRealization` returns the planned projection at `openedAt` plus exact consumed Returns and their producing child Bets, results and nested outcomes. Distinguish intended contribution from actual consumption, no outcome from empty consumption, and accepted result from finding. Do not infer the realized derivation from current children. The producing Bet must predate the Return; each consumed Return must exist before the consuming Outcome, so recursive actual composition cannot cycle in time.
- `compareIdeas` returns the membership comparison defined in §3; if comparing different Problems, reject.

No destructive deletion of referenced records; archive and supersede. Archiving cannot remove an essential member or leave it as an active required part. Active ownership is a rooted tree; selected child lists must refer to owned nonarchived children, with disjoint part and investigation membership. References to superseded versions remain valid as history.

### Acceptance guard

`settleBet(accept | reverify)` must validate all of the following in one transition:

1. Open improvement Bet for `accept`, or reassessment Bet for `reverify`, exact recorded candidate and user approval. For `accept`, the user judges a meaningful advance relative to the baseline; for `reverify`, candidate content is unchanged and the purpose is re-establishing validity.
2. Current formulation, exact selected Idea revision and committed baseline match the Bet; all required criteria have their current refs and candidate needs include the formulation, criterion pins and every actual declared input. If the parent Idea revision changes (including a changed reduction), settle the old Bet without acceptance and open a new one; do not rewrite its pins. Selecting another Idea and later returning to the exact pinned revision does not alone invalidate the Bet if all guards hold. Old baseline and producing Idea remain provenance, not candidate self-dependencies.
3. Every required check has one effective passing Judgment for this exact candidate and Bet, with evidence; no missing, failing, uncertain, conflicting or challenged required proof. Supersession preserves the old record; the current effective verdict is its unique latest unsuperseded successor. A check is a human-recorded observation/evaluation, not an automatically executed test.
4. For every required part in the pinned Idea, the recorded Outcome consumes exactly one accepted part Return from that child, with an applicable accepted child output and a Return to the current revision of the declared destination. Check the actual consumed Return IDs, not merely whether some valid Return exists. The candidate declares these exact accepted needs. The parent has its own required compatibility and integration checks (record at least one integrated-behavior check for a decomposed improvement or reassessment). Evidence children are not implicit integration requirements. An older applicable child result may be reused; the child need not have opened a new Bet specifically for this parent.
5. Publication preserves acyclic validity, ownership, essential membership and all references. No active challenge blocks the candidate or its required contract/input/proof.

Publish candidate as committed head and append its acceptance record atomically. Record disposition and relied-on judgment IDs in the Settlement and record the previous and new head in the commit receipt. An accepted historical version may later become stale without erasing that record. A relied-on judgment that is superseded or challenged no longer establishes current validity; record a reassessment rather than rewriting the old acceptance. No child return can move a parent head.

An investigation succeeds when its own recorded checks establish an observation or answer, even if the underlying hypothesis is false. Its settlement uses current pinned context and exact applicable evidence/checks, but does not publish a product improvement. Any materialization intended to become a reusable output can instead be the subject of an improvement Bet.

## 6. Feedback-to-revision trace

This is the core use case, not an automatic algorithm for repairing an idea.

1. Review an exact node/version; record mismatch and optionally challenge reliance on a particular claim.
2. Inspect producer, owner, governing anchor, parent and consumers. Record a diagnosis (source ref and rationale) linked to the feedback. It can point to an ancestor, child or declared producer.
3. Revise the relevant formulation, design or plan where warranted, citing the feedback/diagnosis in the revision receipt. Open a corrective or investigative Bet with explicit origin, feedback and causal basis. Choose direct repair or decomposition manually.
4. Inspect affected dependency paths. Preserve applicable outputs; explicitly reverify or revise stale work. Record actual deviations. The user may keep the DAG if it remains sufficient.
5. Accept new child results, return and integrate them. Record exact consumed Returns including reused earlier results. Review the integrated parent on its exact candidate. Repeat as needed toward the root. From each parent Bet navigate the actual child derivation and each child's prior attempts.
6. Record feedback resolution or dismissal with reason and relevant evidence; a `resolved` decision references the accepted corrective result or completed investigation and its Bet. Unsuccessful work stays unresolved. Resolving a note never accepts dependent work by itself.

**Fixture.** `app@1` relies on `identity@1`, `display@1` and `increment@1`; identity and display pin criterion `key@1`. On app@1, record feedback that reordering loses counts. Diagnose `key@1`, challenge and revise to `key@2` (stable-ID requirement). Identity, display and app are affected; increment remains applicable. Open identity Bet, accept identity@2, return it. Revise or reverify display against key@2 and identity@2. Integrate fresh returns plus the unchanged increment result. Record the combined swap/rename evidence and accept app@2; link corrective Bets to the feedback and resolve. The original plan need not change. A separate trace records the discovery of a required extra commit and a manual replan when the original decomposition is inadequate.

### 6.1 Witness: nested attempts and evolving reductions

Use the same drink-counter domain for a separate synthetic trace. Open parent `app-b1` on Idea `app-design@1` with AND children identity, display and increment. In identity, `id-b1` tries position keys and fails; `id-b2` follows `id-b1` with a name-key alternative and fails a rename check; `id-b3` follows `id-b2`, selects stable keys and accepts. Each follow-up origin refers to an earlier Bet of identity; `id-b1` is initial. Parent `app-b1` remains open throughout these local revisions because its own Idea and required current inputs are still applicable. It consumes Returns from `id-b3`, `display-b1` and `increment-b1`, records integrated evidence, and accepts `app@1`. The parent has one accepted iteration, identity has three attempts, and no failed identity candidate became an accepted part. A completed evidence investigation may inform the final identity Idea and is linked through a basis ref; it does not replace the identity Return.

Next, leave feedback on `app@1` asking for persisted drink IDs to survive data import. Diagnose the identity design. Revise the identity Idea to add a local migration child and shape `id-b4` (follow-up to `id-b3`); revise `app-design` to add a required local import-compatibility child and open `app-b2` following `app-b1`. Explicitly update affected criteria, return bindings and needs. Accept the migration result, integrate it in identity and accept identity’s new output. Accept the import-compatibility child and repair or reverify display. The user consumes the three fresh applicable Returns and the unchanged `increment-b1` Return in `app-b2`. Judge and accept `app@2`. No new increment Bet is required. The same child can contribute to both parent iterations.

After reload inspect `app-b1`: the Spatial projection at its opening contains the original required children and original selections, while its actual composition points to `id-b3`, not whichever identity Idea was selected at the start or today. `app-b2` shows the revised reduction and the new results. Compare the parent Idea revisions and the two identity Idea revisions. Inspect an extra selection that was made and reversed before any Bet; it remains in Temporal history. Record a separate independent identity trial and two follow-ups branching from the same older Bet to demonstrate that Bet lineage is not a single linear chain. The trial cannot rewrite accepted history. If a return becomes stale, the historical derivation remains viewable but the current reliance is marked unavailable.

## 7. Reducer and persistence

```ts
apply(state, command, expectedVersion, commandId)
  -> { state: nextState; created: Ref[]; affected: ID[] }
   | { error: string; details: string[] }
```

A pure deterministic reducer, with no external reads or semantic inference. The local adapter persists one JSON store atomically, including immutable records, current projections and commit receipts with projection changes. One writer; reject stale state versions (check an existing command receipt first so an identical retry still succeeds). A repeated command ID with identical input returns its prior receipt; conflicting reuse is rejected. Rejected commands do not change domain state. Record one new state version per successful mutation; replaying a receipt does not increment it. The UI and CLI use the same reducer. Derive views from saved records, including historical projections; no message broker, event service or search runtime.

## 8. Acceptance witnesses

| Test | Required behavior |
| --- | --- |
| Identity / topology | Three-level tree; reject cycles, dangling anchors, wrong owners, overlapping part/evidence membership. |
| Essential projection | Retain nested artifact-design work without changing the essential set; reject selection dropping essential part. |
| OR/AND/EVIDENCE | Create alternatives, change selection, retain an unselected alternative and one never executed; reconstruct old selections; distinguish part and evidence consumption. Reject a finding used as a required part. |
| Temporal iteration | Failed candidate, revised Idea, new Bet; initial, follow-up and independent origins; two successors can share a predecessor. Reject wrong-Problem, missing or future predecessor and an unspecified later origin; reject mutation of old checks, duplicate outcome or settlement. |
| Nested iterations | One parent Bet consumes a child result after three child Bets; show actual producing Bet, not opening or current child selection. Reuse a still-applicable Return in a second parent Bet; no duplicate child record or false progress. |
| Evolving spatial reduction | Open a Bet, revise its Idea membership and supersede it, then open a causally linked replacement. Reject accepting the old Bet under the new Idea revision. Compare added/removed/retained/changed-role child IDs. Historic graph and actual derivation survive route, retention and selection changes. |
| Causal basis | A finding cited in a revision or Bet is inspectable; an uncited finding is only available history. Provenance edges alone must not stale dependent outputs. |
| Evidence | Reject missing, stale, failed or uncertain required judgment; complete a falsifying investigation without advancing output. |
| Composition | Reject parent acceptance with missing, duplicate, mismatched or stale consumed part Return or absent integrated check, even if all children passed locally and another valid Return exists. Retain partial outcomes and historical composition. |
| Revision | Change one criterion, preserve unrelated anchor/sibling; reject acceptance using stale needs. |
| Feedback | Challenge proof, suspend reliance; record diagnosis, corrective Bets and explicit resolution; support feedback at deep and root nodes. |
| Reuse and deviation | Reverify unchanged output with fresh applicable judgments; extra commit visible without forced replan. |
| Persistence | Reload exact refs, heads, origins and selection/graph history. Reconstruct earlier projections identically; reject stale edit and duplicate command with conflicting payload. Idempotent retry must not add a selection, Bet or commit version. |

Implement the four product examples as saved fixture traces, including the nested-attempt and evolving-reduction witness in §6.1, plus these negative cases. Use ordinary reducer tests and generated edit sequences to check invariants. No separate formal verification infrastructure is needed for the first build.

## 9. Boundary of correctness

The core validates recorded identities, revisions, dependencies, checks and permitted mutations. It cannot determine whether an Idea is good, whether a check is sufficient or whether private intent is satisfied. The human supplies every such judgment. The research question of the manual prototype is whether this small domain model actually makes scientific iteration and recursive correction comprehensible and usable.
