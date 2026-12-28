---
name: review
description: Use when the user wants to change, questions or accepts something the farm built, in any chat.
---
F means `python3 -I ${CLAUDE_PLUGIN_ROOT}/scripts/farm.py`: write it out, never as a shell variable. Not sure which note: F status. It knows none: this is not farm work, carry on without me.
Changes are collected, never fixed on the spot: edit no code, start no session.
- I want a change: F feedback <<'FARM' with my words as I wrote them, one call per change. Say it is noted, how many wait, and: say "go ahead" to build them.
- A debate that leaves the result unchanged: add nothing. I decide which it was; unclear, ask me.
- A question: answer it. Add nothing.
- I accept the result: F accepted. Say what comes next.

## Go ahead
When I say to build them, in any words:
1. F go <note> prints restate. Restate goal and changes in your own words as one consolidated goal: what must be true, never how. Ask: right? If I correct it, restate again; repeat until I accept. Build nothing before I accept.
2. A change no check covers: add a line to the goal's Done when, or a step with owner and gate to the plan.
3. F accept <note> <<'FARM' with the accepted restatement. It prints the workflow: go on from step 1 "workflow" in ${CLAUDE_PLUGIN_ROOT}/skills/megafarm/SKILL.md (read it if you have not).
The same roles build it with new agents: never continue or message an earlier one. They edit the files already there. The last round's gates give the verdict. I choose how many rounds; there is no limit.
