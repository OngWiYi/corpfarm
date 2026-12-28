---
title: "Front door and review loop"
description: farm.py picks the note and keeps wanted changes until accepted
type: fact
tags: farm,review,feedback
---
`scripts/farm.py` picks the only `ready` note (asks when several) and names the next step: no path or flag needed.
After a run, the `review` skill collects each wanted change in the note's `## Feedback`, in order. "go ahead" gives one restated goal; only after the user accepts it do new agents of the same roles edit the existing files and run the gates again. Works from the note alone in a later chat. Rounds are unlimited.
"I accept" closes the run.
The run state is `.marryhut/run.json`: local, read by the panel.
