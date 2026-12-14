# Operator guide

[Start here](../README.md) · [Scientific rules](SPEC.md) · [Evaluation](EVALUATION.md)

## A local working session

From the `realizing-intent` directory run `node cli.mjs serve`. Open [127.0.0.1 on port 4177](http://127.0.0.1:4177/). To use a clean project directory independently of an existing server, run the following in another terminal.

```sh
node cli.mjs serve --dir .local/scratch --port 4178
```

One server owns active runs in a data directory. Leave it running when closing the tab. Runs continue up to the selected cutoff. After a process restart, unfinished assignments appear as interrupted. Inspect surviving proposals and start a fresh assignment explicitly. Closing a browser is different from stopping a running client.

The server binds to loopback. It checks the local host, session header and the origin on browser writes. Local processes with access to your account can still access project data. Use it on a trusted single-user host. Use a private tunnel to the same port when the server is on your own remote machine. The static HTML includes no dispatch endpoint.

## Quick coding exercise

Start a **New project** from **Projects & examples**. Use the following inputs or your own.

| Field | Example |
| --- | --- |
| Problem title | Count page visits |
| What should improve? | Count visits separately for each exact page path. |
| What must hold? | Two visits to /a and one to /b give counts of 2 and 1. Empty input returns an empty dictionary. |
| First Idea | Increment an entry in a dictionary for each event. |

Choose **Work with agents → Code & verify**. For the procedure, enter “Call counts on interleaved paths and on an empty list.” The Bet captures the current criteria and baseline. Choose **Claude Code** or **Codex**, and a reviewer client. Leave the model field blank to use the local default for Codex and Haiku for Claude Code. The client must already be signed in on the machine running the server.

Use `main.py` as the writable path, Python for the check, and “Implement counts(paths) in main.py using the Python standard library. Each path is a string. Return a dictionary with exact path keys and integer counts.” as the assignment. Paste the following as the check.

```python
from main import counts

observed = counts(["/a", "/b", "/a"])
print(observed)
assert observed == {"/a": 2, "/b": 1}
assert counts([]) == {}
```

Inspect **Review before dispatch**. The preview shows the context, exact versions, read files, write scope, check, clients and limits. Approval starts provider usage. Keep project data local by cancelling before approval. A planning or review request also uses a provider.

For **Share selected source files**, edit the relative paths before preview. Imports and dispatch both require UTF-8 and retain a byte-order mark if present. Switching the pinned Bet keeps your file choices, allowed paths, runtime and check. Selecting different starting files explicitly replaces the starting file list and write paths. Check read-only child modules and selected Returns separately. **Steer from here** keeps the worker or team mode and the selected turn's files.

1. Check the proposed files, verification output, reviewer recommendation and selected turn. A proposed change can fail your check. A process exit of zero means only that this particular script exited successfully.
2. Choose **Record outcome** to attach that exact candidate and observations. If the implementation diverged from a step, record the actual work. A recorded outcome is permanent. An error can be followed by another attempt.
3. In **Results**, judge every check against the recorded evidence. If it passes, select **Settle Bet** and explicitly confirm the advance. Otherwise reject, leave it unresolved or supersede. A provider verdict never advances a head.
4. Add an intent such as “Count /a?ref=x and /a as one page.” Observe the impact. A note leaves earlier reliance intact. Adding or revising a required criterion changes the current contract. A challenge suspends a particular proof while you investigate.
5. Follow the first Bet, keep the existing test cases and add `assert counts(["/a?ref=x", "/a"]) == {"/a": 2}`. Compare the attempted outputs and judgments in **Temporal** and **Compare attempts**.

The code exercise is illustrative. The actual recorded agent programs, outputs and checks are in [the six-job demonstration](../evidence/runs/journey-live.json).

## Let a coordinator ask before coding

Choose **Work with agents → Adaptive team** on an open Bet. Supply the files, writable paths, check and limits as in the direct exercise. The coordinator receives the visible requirements, the assignment, approved inputs and available actions. It chooses its next action from the remaining allowance. Every coordinator call uses a turn.

| Choice | Effect after that decision |
| --- | --- |
| Ask the operator | End this assignment with a question on an exact visible Problem, Idea or criterion. The project's journal stays unchanged. |
| Delegate and review | Use two further turns, one for a worker and one for an independent reviewer. The operator's optional check runs between them. |
| Try a change | One worker proposes a candidate. Run the supplied check. The next coordinator decision can use its actual output. This option needs a check. |
| Request review | Spend a turn to inspect the current unreviewed candidate in a fresh context. |
| Hand back | Stop and explain which decision or evidence is missing. |

A passing recommendation with no failed check returns the result for human review. Other observations can lead to a new decision while budget remains. A proposal cannot expand the assignment, change a check, switch clients, grant itself another call, modify a repository or settle a Bet.

![A live question about the identity of a page](images/question.png)

Open **Work queue → Coordinator questions**, or choose the paused assignment in **Agents**. **Answer question** saves your text together with the question as feedback on the exact subject. This is a suggestion. To change a required contract, use **Add intent** and revise the criterion. A suggestion remains open until you resolve or dismiss it. **Prepare next run** starts a draft with the answer, previous check and file choices. Review the inputs and add a test case before authorizing any new call. A closed answer cannot be reused with that shortcut.

Answering another question may change the assignment context. When the exact target is still visible and applicable, review the new context and answer on that version. Otherwise inspect the earlier subject and prepare current work. If a worker proposed files before the coordinator paused, **Record with decision** requires your reason for judging this outcome without answering. The Results Sheet shows both the question and your decision. A changed context limits the older proposal to late evidence.

Try **Projects & examples → When is it the same page?** The earlier run in **Agents** shows the coordinator question and the saved answer. In the next run, inspect the delegation, worker, Python check and independent assessment. The two assignments are separate. A scripted operator made the input choice for this demonstration. The proposed implementation still needs judgment.

## Work across parts

Choose **Plan** to ask a researcher for a framing and a planner for a hypothesis, method, optional parts and proposed steps. Use **Review the whole plan** to edit the proposal. The reviewed plan can create an alternative Idea, Spec anchors, a work order, and linked parent and child Bets in a single atomic save. Suggested steps start in sequence. Edit each plan step to choose different predecessors and units. Existing parts stay in the selected reduction until explicitly changed.

- **AND** children must each return one accepted, applicable result. **EVIDENCE** children can answer a question even if the original hypothesis fails. You decide whether to cite or use the finding.
- The **Work queue** follows the selected reduction. Ready coding assignments can share a time limit with one to four concurrent clients. A block accepts up to eight distinct Problems. Read each proposed instruction, check and path list before starting. Time waiting for a slot consumes the shared time.
- A worker can change only the allowed text paths. Select required child Returns and include returned modules to bind those exact files into the combined source and tests. Included modules are read-only to the parent worker. Resolve collisions between different children explicitly. A Return may instead be used as a reference.
- The queue pauses at decisions. Inspect the result, settle the child and send a Return to its declared destination. The parent must consume the Return and pass an integrated check of its own. No block implicitly accepts a child or merges its files.
- Start a new attempt after a required context change. Stopped and late work remains available for inspection. A follow-up can start from a prior candidate, including an exact earlier worker turn. Omitted baseline files need a separate acknowledgment when recording a narrower version.

![Work queue](images/queue.png)

## Add intent and inspect reuse

Use **Add intent** at the selected Problem or the version inspector to target an artifact, criterion, step, Idea, Bet or judgment. For a disputed result, choose the observed subject and the exact claim whose use should be suspended. **Feedback** shows consumers, related decisions and corrective attempts. A diagnosis can link the apparent error to a different source. The correction can cite the diagnosis. Resolve explicitly against a verified result, or dismiss with a reason.

If the old code still meets the new requirement, open a reassessment and recheck the same content. This yields a fresh proof without counting an advance. A still-applicable sibling can simply provide its previous Return again if the route and destination remain current.

**Compare attempts** shows actual outputs, added work, removed work, replacements, reverification and shared versions. The version button opens any earlier saved state. **Continue as a copy** forks only the command prefix. An exported project contains its commands, evidence, description and marked checkpoints. Individual provider logs are separate exports from **Agents**. A fork or imported project does not acquire authority over another project's run files.

**Trace contributions** follows Returns from the child that produced them to the parent that used them. Solid arrows denote parts. Dashed arrows mark investigation evidence or unresolved results. Blue paths identify required results that contributed to several committed versions. Use **All recorded outcomes** to inspect rejected and pending attempts. Select any card or choose its Bet in the dropdown. Use **Fit map** on narrow screens. The exact Return, Results Sheet, earlier attempts and **Add intent here** are available in the detail pane.

![Exact contributions and reuse](images/comparison.png)

## Review a project after a work session

Open **Review changes** in the sidebar or from **Work queue**. The default starts at the previous root output change or before the first edit. Pick any journal version. The comparison shows the two endpoint requirements, selected Ideas, exact outputs, decisions after the chosen version and repeated use of earlier work. The status column uses the current state. An unchanged result can still need review.

Open feedback, unresolved Bets and assignment summaries concern the whole current project. A job can finish without a new journal entry. Its displayed version is the one used for dispatch. The check count uses the latest candidate of each run and requires a matching file digest to count a pass. A missing provider meter stays flagged. Refresh for a new snapshot of work in progress.

**Save Markdown** exports the comparison and the project-wide summaries. The report omits raw source bundles, check scripts and provider logs. Review the intent, criterion and feedback text before sharing. Long text excerpts are limited to 900 characters. Use the linked records for full details.

![Project review of a change in identity requirements](images/review.png)

## Connect Claude Code or Codex

In **Connect chat**, copy the generated configuration for the chosen project. Claude Code uses a JSON `mcpServers` entry. Codex uses the shown TOML stanza. The command paths are local to the server machine. From the CLI, generate a project-bound JSON configuration using `node cli.mjs chat two-shifts` for a project with that ID. Restart a chat with the selected configuration.

Try “Use intent_status. Show which version of identity changed and why increment still applies. Draft a clarification on the current identity criterion asking what should happen when two drinks share a name. Show the review link.”

| Tool | Effect |
| --- | --- |
| `intent_status` | Returns the selected project's structure, criteria, feedback and queue disposition. It omits raw source files. |
| `intent_review` | Reads the same comparison, assignment counts and pending decisions as Review changes. Optional `since` selects the starting version. A review link opens the matching view. |
| `intent_draft` | Prepares an editable new project from explicitly supplied intent. |
| `intent_clarify` | Pins a suggestion to an exact `id@revision` and the read project version. |
| `intent_prepare_work` | Prefills a scoped agent form for review. The operator selects the client, file scope and checks. |

The bridge runs on stdio. A draft link resolves to a locally stored JSON proposal identified by its digest. Changes to the project make a previously prepared revision or assignment stale. The bridge neither imports surrounding transcript text automatically nor authorizes dispatch. A chat that reads status can see the intent you saved, so attach it only to a trusted client.

## Bring code in and take it out

**New project → Import starting work** accepts selected text files with editable relative paths. The CLI can instead read the exact committed versions listed in [git-recipe.json](git-recipe.json). Select a small file set that contains no credentials. Directory names and filenames must start with an ASCII letter, digit or underscore. Hidden paths, symlinks in Git, traversal and file/directory collisions are rejected.

```sh
node cli.mjs from-git counter /path/to/checkout docs/git-recipe.json
node cli.mjs list
node cli.mjs source counter root .local/exported-baseline
```

The recipe expects `src/counter.py` and `tests/test_counter.py` in HEAD. Adapt it to the tracked paths in your project. A Git baseline records the commit ID and a SHA-256 digest of the selected files. Dirty changes remain in the checkout. Each source export creates a **new** directory and fails if the destination already exists.

From a Results Sheet, use **Review files & patch** for a candidate with a source bundle. **Imported work** is the default when present. This cumulative patch targets the original selected files and includes changes carried forward from earlier attempts. **Bet baseline** is incremental. It requires every earlier change already on that baseline. A successful Git applicability check alone cannot establish this.

Read the base and candidate IDs, disposition and Git commit when available in the patch preamble. Confirm the starting files against that exact version. Check the patch with `git apply --check /path/to/download.patch`. Unchanged and omitted paths are listed separately. The patch contains text replacements and additions. Omitted files stay untouched, so a checkout with omitted paths can differ from the checked candidate. Deletions, rename metadata, binary changes and file permissions are outside the patch. Review the resulting diff and retest after applying.

## CLI and persistence

```sh
node cli.mjs demo live-copy journey-live
node cli.mjs read live-copy summary
node cli.mjs report live-copy 23
node cli.mjs read live-copy lineage '["app"]'
node cli.mjs read live-copy compareBets '["menu-parent-bet","new-menu"]'
node cli.mjs read live-copy temporal '["menu-child0"]'
node cli.mjs export live-copy > .local/live-copy.json
node cli.mjs import new-copy .local/live-copy.json
node cli.mjs source live-copy app .local/current-source
node cli.mjs source live-copy app .local/previous-source menu-parent-bet
node cli.mjs runs live-copy
```

Use `node cli.mjs extract PROJECT RUN_ID NEW_DIRECTORY TURN` for a particular worker candidate, including one without a settlement. Run `node cli.mjs --help` for all commands. Reads take a JSON array of positional arguments. `node cli.mjs apply PROJECT FILE` accepts one JSON envelope with `commandId`, `expectedVersion` and `command`, or `expectedVersion` and an ordered `commands` array of command IDs and payloads. Examples contain executable command traces for every operation.

Default storage is `.local/workspace`. Projects, handoff drafts and provider runs are separate private files. Keep that whole directory for a complete local backup, including run history. Stop the server before copying a consistent backup. An existing file lock can indicate an interrupted write. Check the lock's recorded PID and ensure all writers are stopped before recovering a leftover lock. Never overwrite a project with an unverified snapshot.

## Operating limits

- Up to 20 small UTF-8 files and 100,000 combined source bytes per assignment. Checks accept 24,000 bytes. Long provider inputs may reach a client limit sooner. File attachments are stored with the local project or run.
- One to seven model turns, five to 900 seconds. Three team turns cover coordination, coding and independent review. Five allow a repair and a second review. Token thresholds apply **between calls**. A running call may exceed a threshold. The Claude allowance is submitted to that client. It cannot cap a Codex account. Usage may be unknown after interruption.
- Claude Code and Codex run in fresh temporary directories with tools restricted. They receive the reviewed context. They propose text files. They cannot certify a result in the scientific store. The client and its signed-in account can send selected material to its provider.
- Optional checks use Linux Bubblewrap, `prlimit`, a working user namespace, system Python 3 and optionally Node. They run on a disposable offline copy with time and resource limits. Python uses `-BS` and the Node check uses `--jitless`. Output is limited to 6,000 bytes. Unsupported checks show their status in the record. This runner is for small local experiments and is unsuitable for arbitrary untrusted repositories.
- The static app can inspect recorded work and edit scientific records. New provider calls and HTTP practice grading require the local server. The server and portable app maintain separate stores. Transfer project history with JSON.
