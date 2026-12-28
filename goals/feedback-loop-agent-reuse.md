---
title: "Feedback loop that reuses level 2 and level 3 agent roles"
status: built
mode: farm
---

## Problem
After a megafarm run (dreamfarm) or a cultivate run (manifestfarm) finishes, the user browses the result and thinks of changes one at a time: it is not what they wanted, it could be better, or they want to debate a point. Today each reply is handled on the spot by the main chat, in small pieces, and the roles that did the work are not brought back. Those roles are micromanager (level 2) and dev, qa, ui, security (level 3) in dreamfarm, and momager (level 2) and dev, qa, ui, security (level 3) in manifestfarm. The user forgets to invoke a skill for feedback, because feedback arrives as ordinary conversation.

## Goal
Feedback is ordinary conversation in the same chat session, with no special command. While the user reviews a finished run, every feedback message is appended, as it arrives, to a feedback section of that run's note: goals/<slug>.md for dreamfarm, plans/<slug>.md for manifestfarm. A debate that ends with the result unchanged adds nothing. A debate that changes the result adds that change. The user decides which of the two it was.

The user marks the end of review by running megafarm (dreamfarm) or cultivate (manifestfarm) on the note. Before anything starts, the plugin restates the collected feedback in its own words as one consolidated goal. If the user corrects the restatement, it restates again until the user accepts. Nothing is built before acceptance.

The re-run spawns new agents of the same level 2 and level 3 roles, for every role that takes part. It never continues an earlier agent. Each new agent is given the earlier result and the consolidated goal, and edits the files the first run left, rather than rebuild them.

When the run completes, marry updates the existing documents in .marryhut/ to match the user's feedback, so no note keeps saying what the feedback overturned.

Dreamfarm and manifestfarm behave the same way. The final verdict comes from the gates of the last round. The user decides how many review rounds happen; the farm sets no limit on them. The existing limits on automatic retries stay as they are.

## Done when
- `node scripts/check-versions.js`
- `npm test`
- `node --test tests/feedback`
- eyes: for dreamfarm, after a finished megafarm run, send three feedback messages in a row without any skill. Open goals/<slug>.md: all three are in its feedback section, in order.
- eyes: for dreamfarm, a debate message that ends with no change does not appear in the feedback section.
- eyes: for dreamfarm, run megafarm on the note. The restatement is shown first, and nothing is built until it is accepted. A correction produces a new restatement.
- eyes: for dreamfarm, after the second run, the agent ids of every micromanager, dev, qa, ui and security that took part are new, none carried over from the first run.
- eyes: for dreamfarm, the files the first run left are edited, and the final verdict names the gates of the last round.
- eyes: for dreamfarm, after the second run, the notes in .marryhut/ that the feedback overturned now state the new fact.
- eyes: for manifestfarm, after a finished cultivate run, send three feedback messages in a row without any skill. Open plans/<slug>.md: all three are in its feedback section, in order, and a no-change debate message is absent.
- eyes: for manifestfarm, run cultivate on the plan. The restatement is shown first and nothing is built until it is accepted. After the second run, every momager, dev, qa, ui and security that took part has a new agent id, the files are edited, the verdict names the last round's gates, and the notes in .marryhut/ that the feedback overturned now state the new fact.
- eyes: both plugin versions are bumped by one patch version in their `plugin.json`.

## Out of scope
- farmpulse UI changes
- changing which agent types exist
- continuing or resuming any earlier agent
- a limit on how many review rounds the user may run
- changing the limits on automatic retries
- reuse across separate chat sessions
