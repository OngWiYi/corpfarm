---
title: "Two step fixture plan"
status: ready
---

## Steps
### 1. Passing step
- owner: dev
- gate: `node -e "process.exit(0)"`
Do nothing; the gate passes.

### 2. Failing step
- owner: qa
- gate: `node -e "process.exit(1)"`
Do nothing; the gate fails and the plan must halt here.
