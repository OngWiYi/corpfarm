---
name: megafarm
description: Build a ready goal note with the agent farm.
disable-model-invocation: true
---
Arguments: <path of a goals note with status: ready> [dry]. Not ready: stop and say run /corpfarm:dream.
Default (cheap): call Workflow with name corpfarm:farm and args {"goal": "<path>", "dry": <true if dry, else omit>, "flat": <true unless the note says mode: farm>, "arena": <true if the note says mode: farm>}. Show its result only; if it has an arena field, show which plan won and why.
If the result says "big tasks pending": for each task in pending start a session (start_session, user_asked, fresh, use_worktree false, name = task id, prompt = its prompt + "Touch only: <files>. Done when: <gate> exits 0.") in one batch. When they end, run each gate with Bash. Add {id, role, state: pass|fail, note} per task to done, then call Workflow again with args {"goal", "plan", "decision", "done"} from the result. Repeat until no big tasks are pending. Each big task costs about 78k tokens.
