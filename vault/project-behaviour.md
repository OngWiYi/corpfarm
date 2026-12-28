---
title: "Project mode"
description: In a Claude project the thread builds; no bosses or Workflow
type: decision
tags: project,workflow,vault
---
Added in 0.5.0: a project has no Workflow tool and already hands out work.
A SessionStart hook sees `CLAUDE_CODE_PROJECTS_SESSION` and prints `project.md`; silent elsewhere.
No bosses, no Workflow: the thread builds. `farm.py check` runs the note's own checks and is the only way to a pass; printing `fail` with exit 0 fails.
Critics still run and nothing is built before a yes.
The machine is wiped after a thread: commit and push goals, plans and `vault/`; never `.marryhut/`.
The panel and prompt row cannot draw in project chats.
