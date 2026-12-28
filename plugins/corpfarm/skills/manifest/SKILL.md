---
name: manifest
description: Shape a plan with the user. Ordered steps, each with an owner and a gate. Outcome only, never how.
disable-model-invocation: true
---
Read ${CLAUDE_PLUGIN_ROOT}/worker.md.
1. Restate my aim in your own words.
2. Write plans/<slug>.md from ${CLAUDE_PLUGIN_ROOT}/plan.template.md. Owners: dev, qa, ui, security, gate. A gate exits 0 on success and tests its own step's result, never git state. Steps say WHAT, never HOW.
3. Run `python3 -I ${CLAUDE_PLUGIN_ROOT}/scripts/plan.py lint <note>` and spawn `estj` on the note. When both say NONE, spawn `krisj`: do the steps cover the outcome?
4. Close every gap the repo can answer yourself. Ask me the rest in one go. Repeat until all say NONE.
5. Show me the steps and ask: accept, and build it now? Accepted: set status: ready. Build: read ${CLAUDE_PLUGIN_ROOT}/skills/megafarm/SKILL.md and follow it. Later: /corpfarm:cultivate, no path needed.
