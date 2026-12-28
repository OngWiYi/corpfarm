---
title: "Checks and token limits"
description: npm test and check:tokens; no CI
type: fact
tags: tests,tokens,ci
---
`npm test` and `npm run check:tokens`. The repo has no CI: only local runs count.
Limits are in `package.json`: 1298 bytes of always-loaded descriptions, 7220 for a small build or change round, 1500 for the project text; agents: 2 small build, 3 change round, 25 large build. They are not to be raised for new features.
Tests and `package.json` stay outside the plugin folder, which is copied whole on install.
