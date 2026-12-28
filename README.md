<img src="plugins/dreamfarm/assets/icon.png" alt="dreamfarm" width="128" align="right">

# corpfarm marketplace

Two plugins sharing Marry and `.marryhut/`: `dreamfarm` (goal-centric) and `manifestfarm` (plan-centric, in progress).

## dreamfarm

Claude Code plugin: dream a goal, megafarm builds it. The corporate ladder does the work. Plain markdown goals, no external services.

- `/dreamfarm:dream` shapes a goal into `goals/<slug>.md`; `toxic-queen` names what is missing.
- `/dreamfarm:megafarm <goal note> [dry]` builds it. Small goals: one dev worker and one gate. Big goals (`mode: farm` in the note): the megalord splits the goal, a micromanager plans each part, the backstabber judges the plans, gates check the result. Three strikes stop a run (`.dreamfarm/strikes/`).
- `/dreamfarm:marry [what to file]` is the librarian. Knowledge lives in `.marryhut/` as plain markdown with `title`, `description`, `type`, `tags`. `scripts/marryhut.py find <words>` returns the 5 best notes without reading the folder; `marryhut.py index` rebuilds `.marryhut/INDEX.md`, the map, and lists gaps (notes over 2.8 KB, no description, dead links). The hut `.marryhut/` is Marry's own and local only (listed in `.git/info/exclude`, never committed): it holds the map `INDEX.md` and her `log.md`; notes live in `vault/` if it exists, else in the hut. Links are `[[name]]` when Obsidian is there (`.marryhut/.obsidian` or the `obsidian` CLI), else relative markdown links. A passing run files what it learned through her.
- `/hud` opens the office panel: budget left, a desk per role, levels, quips. The `Megalord` output style (/config) gives the reports a ruthless-CEO voice.

```
/plugin marketplace add OngWiYi/corpfarm
/plugin install dreamfarm@corpfarm
```
