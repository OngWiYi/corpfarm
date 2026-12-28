---
name: manifest
description: Shape a plan with the user. Ordered steps, each with an owner and a gate. Outcome only, never how.
disable-model-invocation: true
---
Read ${CLAUDE_PLUGIN_ROOT}/worker.md.
1. Restate my aim in your own words. Ask me when unclear.
2. Write plans/<slug>.md from ${CLAUDE_PLUGIN_ROOT}/plan.template.md: front-matter title and status, ordered steps `### <n>. <title>` with `- owner: dev|qa|ui|security|gate` and `- gate: \`<shell command that exits 0 on success>\``, `- size: big` only for a step that needs many files or a person to steer it, then an Outcome line and `- eyes:` lines for what I must look at. Every gate must test its own step's result, never git state. Steps say WHAT, never HOW.
3. Run `python3 -I ${CLAUDE_PLUGIN_ROOT}/scripts/plan.py lint plans/<slug>.md` and spawn `plan-critic` on the note.
4. Show me the gaps and ask. Repeat until lint and plan-critic both say NONE. Then spawn `plan-lead` on the note: it checks the steps cover the outcome. Show me what it lists and ask; repeat until it says NONE.
5. Show me the plan and ask. When I accept, set status: ready. Then say run /manifestfarm:cultivate plans/<slug>.md (add dry first to see the plan checked without building).
