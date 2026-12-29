<img src="plugins/corpfarm/assets/icon.png" alt="corpfarm" width="128" align="right">

# corpfarm

One Claude Code plugin. Shape a goal or a plan, let the corporate ladder build it, then just talk: every change goes back through the farm. Plain markdown, no external services.

```
/plugin marketplace add OngWiYi/corpfarm
/plugin install corpfarm@corpfarm
```

## Use it

| You want | You do | What happens |
|---|---|---|
| Shape an idea | `/corpfarm:dream` | Writes a goal note in `goals/`. `toxic-queen` names what is missing. It ends by offering to build. |
| Shape an ordered plan | `/corpfarm:manifest` | Writes a plan note in `plans/`: steps, each with an owner and a gate. |
| Build it | `/corpfarm:megafarm` | Picks the ready note itself, and asks only when there are several. No path, no flags. |
| Change something after | Just say it, in any chat | Each change is noted in order. Nothing is built yet. |
| Build the changes | "go ahead" | You get the changes back as one goal. Once you say it is right, new agents in the same roles build it, through the same gates. As many rounds as you like. |
| Finish | "I accept", or the panel's button | The run is closed. |

Say a word of the title to pick a note (`/corpfarm:megafarm login`), or `dry` to see the plan first. `/corpfarm:cultivate` is megafarm for plans only. `/corpfarm:marry` files knowledge or tidies it.

## Who does the work

- **Small goals:** one dev and one gate. **Big goals** (`mode: farm`): the megalord splits the goal, micromanagers plan, the backstabber judges, workers build, gates check. Three strikes stop a run.
- **Plans:** step by step, halting at the first gate that still fails. `estj` and `krisj` judge the plan, `momager` replaces a failed step, `tea-cup` finds faults.
- **Marry** the librarian keeps what was learned as small linked notes: in `vault/` if it exists, else in `.marryhut/`, which is hers, local and never committed.
- The `Megalord` and `KrisJ` output styles give the reports a voice.

## In a Claude project

A project already splits and hands out work, so there the farm starts no bosses. It notices by itself, there is nothing to switch on, and you only talk:

- An idea becomes a goal, and the critic names what is missing before anything is built.
- After your yes the thread builds it. It is done only when the goal's own checks pass (`farm.py check` runs them).
- Changes are collected, repeated back and built after your yes.
- Notes go in `vault/` and are committed, because a thread's machine is wiped afterwards.
- The panel cannot draw there.

## The panel

One panel beside the chat, in the PotatoCabbage design: *Sakura* by day, *Neon night* by night, one button to switch.
It shows how full this chat is (chat memory), how much of your plan is left (5-hour and weekly limit, or your organization's spend limit when Claude Code reports it, which it does only behind a Claude apps gateway; else a monthly budget you set yourself in the plugin settings), what was spent, the files Claude changed by name, and **the farm**: its stage, every level with who works on what, what failed and what it needs from you. A finished result stays until you accept it, then the farm rests. The levels need Claude Code 2.1.358 or newer.
Above the prompt there is one row in the same look: chat memory left and money spent.

`/pulse` prints it (`/hud` does the same). Theme (sakura, night, modern, playful, clean, neon), layout (panel, band, both), IDE, changed repos, pipeline link and monthly budget are set in one place: the plugin's settings. Those reach chats on your own computer, not cloud chats. The farm always shows on the panel, resting when nothing runs. More in [docs/panel.md](docs/panel.md).

## Coming from dreamfarm, manifestfarm or farmpulse

They are one plugin now. Remove the old ones, install the new one:

```
/plugin marketplace update corpfarm
/plugin uninstall dreamfarm@corpfarm
/plugin uninstall manifestfarm@corpfarm
/plugin uninstall farmpulse@corpfarm
/plugin install corpfarm@corpfarm
```

Remove only the ones you have. Your notes in `goals/`, `plans/`, `vault/` and `.marryhut/` are read as they are, and so are your panel settings. Commands keep their names under a new prefix: `/dreamfarm:dream` is `/corpfarm:dream`, `/manifestfarm:cultivate` is `/corpfarm:cultivate`.

## Checks

`npm test` runs everything. `npm run check:tokens` fails when the plugin costs more prompt text than the limits in `package.json`, a small build starts more than 2 agents, a round of changes more than 3, or a large build more than 25.
The plugin folder is copied whole on install, so tests and `package.json` stay outside it (`scripts/check-lean.mjs`).
