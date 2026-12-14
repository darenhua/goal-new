# Realizing Intent

A local workspace for improving software one experiment at a time. Give the root a goal, ask coding agents for a candidate, then add a requirement at the exact part that got it wrong. Check which earlier results still hold and bring those results into the next version.

This is a new implementation in its own directory. The design comes from [Realizing Intent](docs/source/Realizing-Intent.md), the [v0.8 product spec](docs/source/recursive_scientific_engineering_spec_v0.8.md) and the [v0.8 functional core](docs/source/recursive_scientific_engineering_functional_core_v0.8.md). The earlier goal-cc controller retains its own Git history, data and clients.

## Start here

The [first-run guide](docs/FIRST-RUN.md) walks through a replay, a correction and a fresh benchmark.

```sh
node cli.mjs serve
```

Open [the local workspace](http://127.0.0.1:4177/). Use Node 24 on Linux for the tested setup. The server has no runtime npm packages. The matching veil grader is bundled under `vendor/veil`. A new workspace starts with **Two shifts**, a recorded coding demonstration. Opening the app, reading a project and replaying examples cost no provider calls. To disable dispatch, start with `node cli.mjs serve --manual-only`.

Without a server, open [the portable app](dist/Realizing-Intent.html) in a current desktop browser. It includes the manual editor, recorded runs, examples and evaluation lab. It saves in browser storage when available. **Export project** before moving the file or clearing the browser. Files opened from disk may have separate storage per path. The [standalone benchmark viewer](dist/veil-paired.html) includes the 72 episodes and their submitted sources.

![Two shifts in the workspace](docs/images/workspace.png)

## See a requirement change

1. Select **Replay 6 steps**. Two workers propose separate modules. The parent starts with no accepted output even after both parts return.
2. At step 3, the service counts three Tea orders and one Coffee order. A name-based key works on that fixed menu.
3. At step 4, Tea becomes Chai. The old implementation loses the link between the names. The identity requirement changes. The old identity and parent need new proof. Increment still applies.
4. At step 5, a worker replaces the key implementation. The parent still needs an integration check.
5. Finish the replay. In **Spatial → Trace contributions**, select the blue increment result and follow it into both versions. Select the newer identity and use **Add intent here** to continue. **Compare attempts** shows the file changes and **Results → Inspect run** opens the check and reviewer.
6. Open **Review changes**. Compare v23 with v39 to see the edited criterion, accepted changes and unchanged result. Use **Save Markdown** to take the handoff with you.

![One increment result contributed to two accepted integrations](docs/images/contributions.png)

The six assignments use real Claude Code and Codex clients. The demonstration operator supplied the examples, accepted results and closed feedback through a script in a separate fixture project. The normal product asks you to make those decisions. At any replay step, **Continue as a copy** starts a separate project from that point.

## Try a change yourself

Open **Identity key → Add intent**. Choose **Revise a criterion**. Try “Keep counts separate even when two distinct drink IDs have the same name.” Give the reason. The preview lists dependent results and unaffected work before anything is saved. If you are unsure how to translate feedback, leave a suggestion first. **Challenge a claim** suspends reliance on the exact reference you select.

A **Problem** owns one output. Its **Ideas** are alternative ways to improve it. An Idea can require parts and can also ask optional questions. A **Bet** is one attempt with a prediction, checks and a pinned baseline. A **Return** is how a parent uses a specific child result. Any depth uses the same controls.

To carry the correction through, open a follow-up Bet on identity, use a worker or enter a candidate manually, record evidence and judge each check. Settle the Bet and return the accepted result. At the parent, open the next Bet, select the new identity and unchanged increment Returns, then verify them together. A reviewer recommendation leaves the decision with you.

## Build something of your own

Choose **Projects & examples → New project**. Describe the goal, at least one observable criterion and an initial Idea. Optionally attach selected UTF-8 files or paste a baseline. For a quick exercise, use the goal “Count visits per page”, a criterion “Two visits to /a and one to /b produce separate totals” and an Idea “Accumulate a dictionary by path.”

- For a direct change, select **Work with agents → Code & verify**. Describe how to verify the result, choose the file the worker can propose and supply a check. Inspect the preview before dispatch. The [operator guide](docs/OPERATIONS.md) includes a complete check.
- Choose **Adaptive team** to let a coordinator decide whether to ask, try a change, delegate code and review, or hand the work back. A question pauses the assignment. Save a clarification at the exact subject and review a new assignment when ready. **When is it the same page?** shows the entire exchange with a real coding client.
- For a larger change, request **Plan**. Edit the proposed reduction, checks and steps. Approve the design, then open **Work queue** for bounded concurrent work. A parent can integrate the exact files of approved child Returns as read-only inputs.
- To start from a conversation, use **Connect chat**. The project-specific MCP configuration supports Claude Code and Codex. A chat can read status and prepare a local review link. Only a reviewed browser submission changes the project or starts a run.
- To take work back to a checkout, open **Results → Review files & patch**. Use the cumulative patch against imported files or an incremental patch against the exact Bet baseline. The workspace never edits the source checkout.

## What the benchmark showed

Each row used eight pairs of three-choice HTTP services. The two agents in a pair faced the same target and feedback protocol. All arms used Claude Code Haiku. The task sets differ across rows.

| Cohort | Realizing Intent | Direct Claude Code | Reported tokens, ours / direct |
| --- | ---: | ---: | ---: |
| Development pilot, team | 7/8 | 6/8 | 354,782 / 100,879 |
| Frozen team | 4/8 | 6/8 | 415,004 known / 107,800 |
| Frozen single worker with alternate interpretations | 4/8 | 3/8 | 81,427 / 134,017 |

Two frozen-team runs stopped with incomplete provider accounting and count as unconfirmed. On the third cohort the worker implemented alternate behaviors before feedback. A local controller changed only flags named in the reply. One rename change caused the grader to discard all three choices. [Replaying the requests](docs/EVALUATION.md) showed deletion still worked. These small trials cannot establish a generally superior strategy.

In **Eval lab**, inspect either arm, use **Open full episode** to replay the benchmark, open submissions as a project, or try a separate correction. The grade stays fixed. **Recovery region**, **Policy choice** and **Changing intent** explore the mathematical assumptions. **Model repair costs** on a Problem applies the calculation to its actual dependencies or selected plan.

## Run a fresh benchmark

Open **Eval lab → Local runs** on the server. Choose **Run calibration** for 24 isolated HTTP controls with no provider calls. Choose **Set up a trial** for a real coding agent. The default team has one HTTP service, two reviews, 90 seconds and a threshold of 60,000 reported tokens. You can select one worker or explicitly add a matched direct Claude Code run. Check the contract and approve account usage before dispatch.

The server saves each batch separately. Reload **Local runs** to inspect submissions, compare the disclosed group with the final grade, download an offline viewer or open a copy of a submitted solution as a project. A confirmation is a benchmark result. The operator still decides whether to accept project work.

## Documentation

| Goal | File |
| --- | --- |
| Use agents, chat, Git, the CLI and local storage | [Operations](docs/OPERATIONS.md) |
| Understand the constraints, read model and manual workflow checks | [Implementation and coverage](docs/SPEC.md) |
| Regrade the scores or run a fresh benchmark | [Evaluation](docs/EVALUATION.md) and [declared protocol](eval/PROTOCOL.md) |
| Trace formulas to code and tests | [Quantitative model](docs/MATH.md) |
| See design dependencies and review findings | [Delivery graph](docs/BUILD.md) and [review record](docs/REVIEW.md) |
| Rebuild or test the distribution | [Verification](docs/VERIFY.md) |

**Scope.** This release handles small selected text files, bounded local agent turns, isolated Python or Node checks, and explicit human judgments. It has no Git push, PR publication, unattended approvals or remote user accounts. A submitted check is evidence about the cases tested. Soundness of the decomposition and satisfaction of private intent remain human judgments.
