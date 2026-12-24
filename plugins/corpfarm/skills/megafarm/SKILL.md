---
name: megafarm
description: Build a ready goal note with the agent farm.
disable-model-invocation: true
---
Arguments: <path of a goals note with status: ready, or of a bible brief (.bible/briefs/NN-slug.md) whose front-matter has executor: corpfarm> [dry]. A bible brief is ready as it is: its Goal, Done when and Out of scope are the note, the bible already planned and challenged it, so never ask for dream. Not ready: stop and say run /corpfarm:dream.
Default (cheap): call Workflow with name corpfarm:farm and args {"goal": "<path>", "dry": <true if dry, else omit>, "flat": <true unless the note says mode: farm>, "arena": <true if the note says mode: farm>}. Show its result; if it has an arena field, show which plan won and why.
If the result says "big tasks pending": for each task in pending start a session (start_session, user_asked, fresh, use_worktree false, name = task id, prompt = "[farm:<task id> <role>] " + its prompt + "Touch only: <files>. Done when: <gate> exits 0.") in one batch. When they end, run each gate with Bash. Add {id, role, state: pass|fail, note} per task to done, then call Workflow again with args {"goal", "plan", "decision", "done"} from the result. Repeat until no big tasks are pending. Each big task costs about 78k tokens.

## Human check (not done until I accept)
After the result, list what I must look at (the note's `eyes:` lines, how to see each) and ask: accept, or what to change? Then wait.
My reply is feedback on this run: handle it HERE. Never start or offer a new session for feedback, a fix or a question, and never forward this conversation to one.
- Small (up to 3 files): fix it yourself, run the note's Done-when commands, ask again.
- Larger: add it to the note's Done when as a check, set status: ready, call the Workflow again here, ask again.
- Unclear: ask me.
Only the workflow's "big tasks pending" (or `session`) may start a session; feedback on its work still comes here, or goes to that same session with SendMessage.
Keep the [farm:...] marker: it is how the HUD here traces a child session.
