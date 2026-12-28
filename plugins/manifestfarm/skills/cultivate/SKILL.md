---
name: cultivate
description: Carry out a ready plan note step by step, gate by gate, halting at the first step that still fails.
disable-model-invocation: true
---
Arguments: <path of a plan note with status: ready> [dry] [noMarry]. Run `python3 -I ${CLAUDE_PLUGIN_ROOT}/scripts/plan.py lint <path>`; not NONE, or status not ready: stop and say run /manifestfarm:manifest.
Default (cheap): call Workflow with name manifestfarm:cultivate and args {"plan": "<path>", "root": "${CLAUDE_PLUGIN_ROOT}", "dry": <true if dry, else omit>, "noMarry": <true if noMarry, else omit>}. Show its result: per step its owner, gate command and exit code. A dry result only checks the plan: no step runs; show its faults.
If the result says "big steps pending": for each step in pending start a session (start_session, user_asked, fresh, use_worktree false, name = "step <n>", prompt = "[cultivate:<n> <owner>] " + its body + " Done when: <gate> exits 0.") in one batch. When they end, run each gate with `python3 -I ${CLAUDE_PLUGIN_ROOT}/scripts/plan.py gate <path> <n>`. Then call Workflow again with args {"plan", "root", "done": [{"n", "state": "pass"|"fail"}, ...]} (every step so far that passed, plus the big ones). Repeat until no big step is pending. Each big step costs about 78k tokens.
Done only when the result says done: true (every gate exited 0). If it says halted, name the failed step and its gate output, say later steps stayed pending and the plan is NOT done. If it says stopped (maxAgents, three strikes), say why. Never say done otherwise.
Marry files the run under .marryhut/ and rebuilds INDEX.md inside the workflow; do not file it again.

## Human check (not done until I accept)
After the result, run `python3 -I ${CLAUDE_PLUGIN_ROOT}/scripts/plan.py eyes <path>`, list those lines (what I must look at, how to see each) and ask: accept, or what to change? Then wait.
My reply is feedback on this run: handle it HERE. Never start or offer a new session for feedback, a fix or a question, and never forward this conversation to one.
- Small (up to 3 files): fix it yourself, run the affected gates, ask again.
- Larger: add a step with its gate to the plan, set status: ready, call the Workflow again here, ask again.
- Unclear: ask me.
Only the workflow's "big steps pending" may start a session; feedback on its work still comes here, or goes to that same session with SendMessage.
