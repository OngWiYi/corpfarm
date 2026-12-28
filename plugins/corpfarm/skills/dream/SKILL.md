---
name: dream
description: Shape a work goal with the user. Outcome only, never how.
disable-model-invocation: true
---
Read ${CLAUDE_PLUGIN_ROOT}/worker.md.
1. Restate my goal and the problem in your own words.
2. Write goals/<slug>.md from ${CLAUDE_PLUGIN_ROOT}/goal.template.md. mode: farm only if it spans several areas or needs parallel work, else flat.
3. Run `python3 -I ${CLAUDE_PLUGIN_ROOT}/scripts/goal_lint.py <note>` and spawn `toxic-queen` on the note.
4. Close every gap the repo can answer yourself. Ask me the rest in one go. Spawn her again only if Goal or Done when changed. Repeat until both say NONE.
5. Set status: ready. Show the goal in 3 lines and ask: build it now? Yes: read ${CLAUDE_PLUGIN_ROOT}/skills/megafarm/SKILL.md and follow it. Later: /corpfarm:megafarm, no path needed.
