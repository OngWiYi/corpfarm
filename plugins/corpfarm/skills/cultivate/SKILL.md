---
name: cultivate
description: Carry out a ready plan step by step, halting at the first gate that still fails. No path needed.
disable-model-invocation: true
---
Read ${CLAUDE_PLUGIN_ROOT}/skills/megafarm/SKILL.md and follow it with `F go plan $ARGUMENTS` in step 1. Per step show its owner, gate and exit code. Halted: name the step; later steps never ran, the plan is not done.
