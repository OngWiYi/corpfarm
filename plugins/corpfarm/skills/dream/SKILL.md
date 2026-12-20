---
name: dream
description: Shape a work goal with the user. Outcome only, never how.
disable-model-invocation: true
---
Read ${CLAUDE_PLUGIN_ROOT}/worker.md.
1. Restate my goal and the problem in your own words. Ask me when unclear.
2. Write goals/<slug>.md from ${CLAUDE_PLUGIN_ROOT}/goal.template.md.
3. Run `python3 -I ${CLAUDE_PLUGIN_ROOT}/scripts/goal_lint.py <note>` and spawn `toxic-queen` on the note.
4. Show me the gaps and ask. Repeat until lint and toxic-queen say NONE. Do not stretch the goal yourself: megalord does that first, before any plan. Then set status: ready, and mode: farm only if the goal spans several areas or needs parallel work, else flat.
