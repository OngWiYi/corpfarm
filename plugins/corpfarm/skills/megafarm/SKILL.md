---
name: megafarm
description: Build a ready goal note with the agent farm.
disable-model-invocation: true
---
Arguments: <path of a goals note with status: ready> [dry]. Not ready: stop and say run /corpfarm:dream.
Always run it in THIS session: never start a session for the run or any task, since the HUD can only trace work started here.
Call Workflow with name corpfarm:farm and args {"goal": "<path>", "dry": <true if dry, else omit>, "flat": <true unless the note says mode: farm>, "arena": <true if the note says mode: farm>}. Show its result; if it has an arena field, show which plan won and why.

## Human check (not done until I accept)
After the result, list what I must look at (the note's `eyes:` lines, how to see each) and ask: accept, or what to change? Then wait.
My reply is feedback on this run: handle it HERE. Never start or offer a new session for feedback, a fix or a question, and never forward this conversation to one.
- Small (up to 3 files): fix it yourself, run the note's Done-when commands, ask again.
- Larger: add it to the note's Done when as a check, set status: ready, call the Workflow again here, ask again.
- Unclear: ask me.
