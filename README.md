<img src="plugins/dreamfarm/assets/icon.png" alt="dreamfarm" width="128" align="right">

# corpfarm marketplace

Three plugins. `dreamfarm` (goal-centric) and `manifestfarm` (plan-centric) share Marry and `.marryhut/`. `farmpulse` is the one UI: session details plus a panel for each farm plugin installed. The farms run fine without it.

## dreamfarm

Claude Code plugin: dream a goal, megafarm builds it. The corporate ladder does the work. Plain markdown goals, no external services.

- `/dreamfarm:dream` shapes a goal into `goals/<slug>.md`; `toxic-queen` names what is missing.
- `/dreamfarm:megafarm <goal note> [dry]` builds it. Small goals: one dev worker and one gate. Big goals (`mode: farm` in the note): the megalord splits the goal, a micromanager plans each part, the backstabber judges the plans, gates check the result. Three strikes stop a run (`.dreamfarm/strikes/`).
- `/dreamfarm:marry [what to file]` is the librarian. Knowledge lives in `.marryhut/` as plain markdown with `title`, `description`, `type`, `tags`. `scripts/marryhut.py find <words>` returns the 5 best notes without reading the folder; `marryhut.py index` rebuilds `.marryhut/INDEX.md`, the map, and lists gaps (notes over 2.8 KB, no description, dead links). The hut `.marryhut/` is Marry's own and local only (listed in `.git/info/exclude`, never committed): it holds the map `INDEX.md` and her `log.md`; notes live in `vault/` if it exists, else in the hut. Links are `[[name]]` when Obsidian is there (`.marryhut/.obsidian` or the `obsidian` CLI), else relative markdown links. A passing run files what it learned through her.
- The `Megalord` output style (/config) gives the reports a ruthless-CEO voice. The live panel comes from `farmpulse`.

## manifestfarm

Plan-centric twin: `/manifestfarm:manifest` writes `plans/<slug>.md` (ordered steps, each with an owner and a gate; `estj` critiques it, `krisj` checks it covers the outcome), `/manifestfarm:cultivate <plan> [dry]` carries it out step by step and halts at the first gate that still fails (`momager` replans a failed step, `tea-cup` reports faults).

## farmpulse

The session pulse for the farm: cost, usage and context left, turns, tool calls, time, optionally the repos changed in the session folder (click to open in your IDE), plus the dreamfarm and manifestfarm panels. `/pulse` prints it, `/farm-settings` sets theme (modern, playful, clean, neon), layout (panel, band, both), IDE, changed repos and pipeline link. Settings are saved in `~/.claude/corpfarm/config.json`.

```
/plugin marketplace add OngWiYi/corpfarm
/plugin install dreamfarm@corpfarm
/plugin install manifestfarm@corpfarm
/plugin install farmpulse@corpfarm
```

Plugin dirs are copied whole on install, so they hold runtime files only; `scripts/check-lean.mjs` fails when one gains a `package.json`, tests or a `tsconfig.json`.
