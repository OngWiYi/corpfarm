---
name: megafarm
description: Build a ready goal or plan with the farm. No path needed.
disable-model-invocation: true
---
F means `python3 -I ${CLAUDE_PLUGIN_ROOT}/scripts/farm.py`: write it out, never as a shell variable. I may name a note or add dry; I never have to.
1. Run F go $ARGUMENTS. Its JSON says what to do:
- choose: ask me which note, then F go <it>.
- problems: show them and the next step. Stop.
- restate: go to "Go ahead" in ${CLAUDE_PLUGIN_ROOT}/skills/review/SKILL.md.
- workflow: call Workflow with exactly that name and args.
2. "big tasks pending" or "big steps pending": per pending item start a session (start_session, user_asked, fresh, use_worktree false, name = its id or step n, prompt = "[farm:<id or n> <role or owner>] " + its prompt or body + the accepted restatement if any + " Touch only: <files>. Done when: <gate> exits 0."), all in one batch, about 78k tokens each. When they end, run each gate (a plan: `python3 -I ${CLAUDE_PLUGIN_ROOT}/scripts/plan.py gate <note> <n>`). Call Workflow again with the same args plus done: every passed or failed {id, role, state, note} or {n, state}, and for a goal the result's plan and decision. Repeat until none is pending.
3. dry: show the plan and its faults, ask: build it? Stop.
4. Run F done pass if the result says pass: true or done: true, else F done fail <what failed, max 12 words>.
5. Show the verdict, any failing gate's output, why the winning arena plan won, and F's look lines (how to see each). Ask: accept it, or what to change?
All I say next about this result goes through the corpfarm:review skill, never plain chat.
