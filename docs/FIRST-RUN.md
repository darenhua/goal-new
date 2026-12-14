# Realizing Intent · first run

You can see a complete experiment, change what a child must do, and inspect the consequences without paying for a model call. The example starts with a drink counter that works on one menu. A customer renames Tea to Chai, exposing a mistake in what the agent thought a drink was.

## Open the workspace

| What you want | How to open it |
| --- | --- |
| Explore, edit and replay offline | Open `Realizing-Intent.html` in a desktop browser. Use **Export project** to keep a portable copy of your edits. |
| Use coding agents, chat or fresh grading | On the machine running the server, open [the local workspace](http://127.0.0.1:4177/). |
| Inspect the recorded benchmark | Open `veil-paired.html`. Choose a cohort first. Each trial contains the submitted source, feedback and grade. |

For a new installation, unpack `Realizing-Intent-source.zip` on Linux. Keep the included `veil` folder next to `realizing-intent`. From `Realizing-Intent-kit` run the following with Node 24.

```sh
cd realizing-intent
node cli.mjs serve
```

The server has no runtime npm dependencies. Agent runs use a signed-in local Claude Code or Codex client. Live benchmark trials use Claude Code. Local verification needs Python 3, Bubblewrap, `prlimit` and a working user namespace. Keep the server open. When connecting from another machine use a private tunnel to port 4177.

## See why the second version works

A new installation starts with **Two shifts**. You can also select it in **Projects & examples**.

1. **Replay 6 steps** takes you through a real planning assignment, two parallel workers and the parent integration. Notice that returning both modules still leaves the parent unaccepted.
2. At step 3 the old integration works for a fixed menu. At step 4 a requirement changes on **Identity key**. Counts should follow the drink across a rename. The old identity proof and its parent need review. Increment remains applicable.
3. Step 5 shows the new key. Only step 6 establishes the integrated change. Finish the replay and open **Spatial → Trace contributions**. Both parent versions consume the same blue increment result. Choose an identity result to see the specific attempt that produced it.
4. **Review changes** compares v23 with v39. Read the revised criterion and save the Markdown handoff. The five submitted candidates in this example passed their recorded checks. The first integration still failed the later requirement.
5. In **Results**, inspect the files and individual check logs. In **Agents**, inspect the roles and reviewer. A script supplied the human decisions for this demonstration. You make the approvals in your projects.

## Make a correction at any depth

Use **Continue as a copy** from a replay step to preserve the original. Select a problem, or choose a result in **Trace contributions → Add intent here**.

- Leave a suggestion to record a question.
- Revise a criterion to change the requirement. The preview identifies stale and unaffected work.
- Challenge an exact claim to suspend reliance while investigating it.

At the affected node, open a follow-up Bet, pin a prediction and define how to verify it. Choose **Assign coding work** or enter a manual outcome. Record what happened, judge the checks and settle the attempt. Send the exact child result back to its destination. At the parent select the new result and still-valid earlier parts. Verify their integration before deciding whether the parent is better.

## Try the benchmark

In **Eval lab → Local runs** choose **Run calibration**. The three expected results are 4/8 for separate reviews, 5/8 for two choices together followed by one, and 7/8 when all errors are reported together. These are synthetic recovery checks.

**Eval lab → Live comparisons → Inspect → Open full episode** opens the original record for either arm in a new tab. This works in both editions. The recorded comparisons have a separate [local viewer](http://127.0.0.1:4177/viewer).

Choose **Set up a trial** to try a live agent. Review the task and cost limits before approving. Adding the direct comparison authorizes a second episode. Each episode has 90 seconds, two HTTP reviews and a 60,000-token threshold. A call can cross the threshold. **Inspect** shows what was disclosed and what the grader detected. **Save viewer** downloads the batch. Opening an episode as a project preserves the original score.

| Recorded trial | Realizing Intent | Direct Claude Code |
| --- | ---: | ---: |
| Development pilot | 7/8 | 6/8 |
| Frozen team | 4/8 | 6/8 |
| Single worker with alternatives | 4/8 | 3/8 |

Two frozen-team episodes had incomplete provider accounting. Their unsubmitted drafts received no credit. The rows use different services and small samples. These results do not establish a general advantage.

## Try a coordinator question

Open **Projects & examples → When is it the same page? → Count visits → Agents**. Select the earlier assignment to see a question about query strings. The saved answer changed what the worker implemented in the next assignment. To try this on your own project, choose **Adaptive team**. A question stops the current assignment. **Answer question** saves your reply as feedback. **Prepare next run** lets you review the check, files and limits before approving another call.

## Where to look in the source kit

Open `realizing-intent/README.md` for the illustrated index. In `docs/`, `OPERATIONS.md` includes a coding exercise, the chat bridge and Git patch workflow. `SPEC.md` maps the command rules to browser actions and tests. `MATH.md` explains which guarantees depend on which assumptions. `EVALUATION.md` documents the trials and missing measurements. `VERIFY.md` explains the clean rebuild. The three original design documents are preserved in `docs/source/`.
