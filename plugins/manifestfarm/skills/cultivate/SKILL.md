---
name: cultivate
description: Carry out a ready plan note step by step, gate by gate, halting at the first step that still fails.
disable-model-invocation: true
---
Arguments: <path of a plan note with status: ready> [dry] [noMarry]. Run `python3 -I ${CLAUDE_PLUGIN_ROOT}/scripts/plan.py lint <path>`; not NONE, or status not ready: stop and say run /manifestfarm:manifest.
If the note has a `## Feedback` section with items not tagged `(round n)` (check: `python3 -I ${CLAUDE_PLUGIN_ROOT}/scripts/plan.py steps <path> dry`, its `feedback` list), this is a re-run on review feedback: first do "Restate the feedback" below, build nothing, and only after I accept pass `"accepted": "<the accepted restatement>"` in every Workflow call.
Default (cheap): call Workflow with name manifestfarm:cultivate and args {"plan": "<path>", "root": "${CLAUDE_PLUGIN_ROOT}", "dry": <true if dry, else omit>, "noMarry": <true if noMarry, else omit>, "accepted": <the accepted restatement, only on a feedback re-run>}. A re-run always spawns new momager, dev, qa, ui and security agents: never continue or message an earlier one. They edit the files the earlier round left. Show its result: per step its owner, gate command and exit code. A dry result only checks the plan: no step runs; show its faults.
If the result says "big steps pending": for each step in pending start a session (start_session, user_asked, fresh, use_worktree false, name = "step <n>", prompt = "[cultivate:<n> <owner>] " + its body + (on a feedback re-run: " Consolidated goal, accepted by the user: <accepted>. Edit the files the earlier round left, do not rebuild them.") + " Done when: <gate> exits 0.") in one batch. When they end, run each gate with `python3 -I ${CLAUDE_PLUGIN_ROOT}/scripts/plan.py gate <path> <n>`. Then call Workflow again with args {"plan", "root", "done": [{"n", "state": "pass"|"fail"}, ...]} (every step so far that passed, plus the big ones). Repeat until no big step is pending. Each big step costs about 78k tokens.
Done only when the result says done: true (every gate exited 0). If it says halted, name the failed step and its gate output, say later steps stayed pending and the plan is NOT done. If it says stopped (maxAgents, three strikes), say why. Never say done otherwise. On a re-run the verdict is the last round's gates only.
Marry files the run under .marryhut/ and rebuilds INDEX.md inside the workflow; do not file it again.

## Human check (not done until I accept)
After the result, run `python3 -I ${CLAUDE_PLUGIN_ROOT}/scripts/plan.py eyes <path>`, list those lines (what I must look at, how to see each) and ask: accept, or what to change? Then wait.
My replies are feedback on this run, ordinary chat with no command. Feedback is collected, not fixed on the spot: do not edit files, run gates, add steps or start a session for it. Never start or offer a new session for feedback, a fix or a question, and never forward this conversation to one.
- A message that asks for a change (not what I wanted, could be better, a debate that ends changing the result): append it to the note's feedback section as it arrives, in order, with `python3 -I ${CLAUDE_PLUGIN_ROOT}/scripts/plan.py feedback <path> <hex of the message, utf-8>`. This also sets a built plan back to ready. Say it was added.
- A debate that ends with the result unchanged: add nothing. I decide which it was; unclear: ask me.
- A question: answer it; add nothing.
I end the review by running cultivate on the note again.

## Restate the feedback (re-run only)
Read the `## Feedback` items. Restate them in your own words as one consolidated goal (what must be true after the re-run, never how), show it and ask: accept, or what to change? If I correct it, restate again; repeat until I accept. Build nothing, and call no Workflow, before I accept. The number of review rounds is mine: set no limit. Existing limits on automatic retries stay.
On a re-run the plan's steps run again with new agents. If the feedback needs work no step covers, add a step with its owner and gate to the plan before the Workflow call, then run lint. After the run, marry has updated the notes in .marryhut/ the feedback overturned; then do the Human check again.
