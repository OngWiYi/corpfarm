---
title: "One plugin, corpfarm"
description: dreamfarm, manifestfarm and farmpulse merged into corpfarm
type: decision
tags: plugin,layout,migration
---
The repo is one plugin, `plugins/corpfarm`, 0.5.1 (2026-12-28, PRs 5-13). dreamfarm, manifestfarm and farmpulse are gone (0.4.0, breaking): users uninstall them and install corpfarm; steps in `README.md`. Notes and panel settings carry over.
No YouTrack or consumers here; those are code-farming only.
[Feedback loop goal](../goals/feedback-loop-agent-reuse.md) is built (PR 7 set the status so megafarm would not build it again). It names the old plugins, and its "out of scope: reuse across chat sessions" no longer holds: [review loop](front-door.md). Its `eyes:` checks were not replayed.
PR 6 untracked `.idea/`: pulling it deletes those files from an older checkout, so copy them aside first.
