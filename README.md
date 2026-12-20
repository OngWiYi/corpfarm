# corpfarm

Claude Code plugin for routine coding work. Plain markdown goals, no external services.

- `/corpfarm:define` shapes a goal into `goals/<slug>.md`; `critic` names what is missing.
- `/corpfarm:build <goal note> [dry]` builds it. Small goals: one dev worker and one gate. Big goals (`mode: farm` in the note): the lead splits the goal, a planner plans each part, the auditor judges the plans, gates check the result. Three strikes stop a run (`.corpfarm/strikes/`).
- `/hud` opens a panel with context left and every worker.

```
/plugin marketplace add OngWiYi/corpfarm
/plugin install corpfarm@corpfarm
```
