# corpfarm

Claude Code plugin for routine coding work. Plain markdown goals, no external services.

- `/corpfarm:define` shapes a goal into `goals/<slug>.md`; `critic` names what is missing.
- `/corpfarm:build <goal note> [dry]` builds it. Small goals: one dev worker and one gate. Big goals (`mode: farm` in the note): the lead splits the goal, a planner plans each part, the auditor judges the plans, gates check the result. Three strikes stop a run (`.corpfarm/strikes/`).
- `/corpfarm:marry [what to file]` is the librarian. Knowledge lives in `kb/` as plain markdown with `title`, `description`, `type`, `tags`. `scripts/kb.py find <words>` returns the 5 best notes without reading the folder; `kb.py index` rebuilds `kb/INDEX.md`, the map, and lists gaps (notes over 2.8 KB, no description, dead links). Links are `[[name]]` when Obsidian is there (`kb/.obsidian` or the `obsidian` CLI), else relative markdown links. A passing run files what it learned through her.
- `/hud` opens a panel with context left and every worker.

```
/plugin marketplace add OngWiYi/corpfarm
/plugin install corpfarm@corpfarm
```
