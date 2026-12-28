---
name: megafarm
description: Build a ready goal note with the agent farm.
disable-model-invocation: true
---
Arguments: <path of a goals note with status: ready> [dry]. Not ready: stop and say run /dreamfarm:dream.
If the note has a "## Feedback" section, this is a re-run after review: first restate the Goal plus every feedback entry, in your own words, as one consolidated goal, and ask me to accept it. If I correct it, restate again; repeat until I accept. Build nothing before I accept. Then add "rerun": true and "restated": "<the accepted restatement>" to the Workflow args. Its agents are all new (micromanager, dev, qa, ui, security): never continue or message an earlier one; they edit the files the first run left. Marry updates the .marryhut/ notes the feedback overturned. The verdict comes from the gates of this last round.
Default (cheap): call Workflow with name dreamfarm:farm and args {"goal": "<path>", "dry": <true if dry, else omit>, "flat": <true unless the note says mode: farm>, "arena": <true if the note says mode: farm>}. Show its result; if it has an arena field, show which plan won and why.
If the result says "big tasks pending": for each task in pending start a session (start_session, user_asked, fresh, use_worktree false, name = task id, prompt = "[farm:<task id> <role>] " + its prompt + "Touch only: <files>. Done when: <gate> exits 0.") in one batch. When they end, run each gate with Bash. Add {id, role, state: pass|fail, note} per task to done, then call Workflow again with args {"goal", "plan", "decision", "done"} from the result. Repeat until no big tasks are pending. Each big task costs about 78k tokens.

## Human check (not done until I accept)
After the result, list what I must look at (the note's `eyes:` lines, how to see each) and ask: accept, or what to change? Then wait.
My replies after the result are feedback on this run, ordinary chat, no skill needed. Feedback is collected, not fixed on the spot: build nothing, edit no code. Never start or offer a new session for feedback, a fix or a question, and never forward this conversation to one.
- A message that asks for a change (not it, could be better, add, remove, different): append it, as I wrote it, to the "## Feedback" section of the note (create the section at the end if missing), one bullet per message, in order. Say it was added.
- A debate that ends with the result unchanged: add nothing. I decide which it was; if unclear, ask me.
- A question: answer it, add nothing.
- Set the note's status to ready again. I end review by running /dreamfarm:megafarm on the note: it restates the feedback, and rebuilds only after I accept. I choose how many rounds; there is no limit.
Only the workflow's "big tasks pending" (or `session`) may start a session; feedback on its work still comes here, or goes to that same session with SendMessage.
Keep the [farm:...] marker: it is how the HUD here traces a child session.
