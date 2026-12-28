# farmpulse

The one UI plugin of the corpfarm marketplace: a live pulse of the session beside the chat, plus the farm.

- **Always on:** cost, rate-limit usage left (5-hour / weekly / monthly, with reset times; hidden when Claude Code gives no reading), context left, turns, tool calls and elapsed time.
- **Changed repos (`showChangedRepos`):** the repos Claude changed inside this session's folder, for this round and the whole session (new / edited / deleted counts). Click a repo to open it in your IDE. An optional pipeline link per repo comes from `pipelineUrl`.
- **The farm:** a section in the side pane and a compact line in the band for each farm plugin that has published state: **dreamfarm** (one row per role with its task and state) and **manifestfarm** (the plan title, each step with its state, owner and gate result).

It works alone: with no farm plugin installed it shows only the session details. With dreamfarm or manifestfarm installed (and started) it adds their panels. A plugin that never published is not shown.

## Install

```bash
/plugin install farmpulse@corpfarm
```

## Commands

`/pulse` prints the whole summary as text (farm included) and opens the pane when the layout has one.

`/farm-settings` opens the settings pane and prints the current values. It also takes text:

```text
/farm-settings theme neon
/farm-settings layout band
/farm-settings ide vscode
/farm-settings showChangedRepos off
/farm-settings pipelineUrl https://ci.example.com/job/{repo}/
/farm-settings pipelineUrl none
```

## Settings

| key | values | default |
|---|---|---|
| `theme` | `modern` · `playful` · `clean` · `neon` | `modern` |
| `layout` | `panel` (side pane) · `band` (above the prompt) · `both` | `both` |
| `ide` | `auto` · `webstorm` · `intellij` · `vscode` · `cursor` · `claude` · `notepadpp` (Windows only) | `auto` |
| `showChangedRepos` | `true` · `false` | `true` |
| `pipelineUrl` | URL template, `{repo}` is replaced by the repo name; empty = no link | `""` |

Effective config = defaults, then the plugin's `userConfig` (set at install or in `/config`), then `~/.claude/corpfarm/config.json`. The file is re-read at session start and whenever `/farm-settings` runs.

The IDE choice offers only the IDEs detected on this machine (install paths, JetBrains Toolbox, CLI launchers on `PATH`), plus `auto` and `claude`.

## Behaviour

- **Themes** style everything, the farm rows included: colours, icons, labels, meters. `playful` is pastel with emoji and hearts; `neon` glows magenta/cyan/lime on a dark field with block meters and shouty labels; `clean` has no emoji and plain meters.
- **The band** (above the prompt) is one short row with no border: compact meters (cost, context, usage), a **Pulse** button that opens or closes the side pane, and one short farm line per published farm plugin. Changed repos never appear in the band.
- **Layout:** `panel` draws only the side pane, `band` only the row above the prompt, `both` both. On a non-terminal surface a one-line status under the prompt is always kept.
- **Which files count:** files changed inside the session's folder or a folder added with `/add-dir`, in any repo. Edit / Write / NotebookEdit targets (and plain `rm` / `git rm` paths) are recorded as they happen; everything else is caught by `git status` after each tool call that can change files. Files already dirty when the session started are left out until they change again.
- **Opening a repo:** the configured IDE (`auto` = the first installed of WebStorm, IntelliJ IDEA, Cursor, VS Code, Notepad++) is launched with `$.process.run`. With `ide: claude`, or when the launch fails, the repo opens in a pane inside Claude listing its changed files.

## Limits of the mod API

- No getter for the session's extra directories: they are collected from the `DirectoryAdded` event, so directories added before the plugin loaded are not known.
- No platform getter: the platform comes from `OS=Windows_NT` (or a drive-letter cwd) for Windows, then the macOS system marker file, else Linux.
- No "open this folder" call, so `ide: claude` shows the repo in a pane.
- `userConfig` cannot be changed at runtime by a plugin, which is why the settings command writes the override file.
