---
title: "Spend limit and monthly budget"
description: Why the organization limit may be missing and how the typed budget counts
type: fact
tags: panel,budget,limits,cost
---
Claude Code gives plugins a spend limit only behind a Claude apps gateway. With direct sign-in the panel cannot read it: it says so, never a blank or invented bar. The limit's period is not given, so the label "Organization limit" does not say monthly.
Since 0.5.1 the user can type a budget: since 0.6.0 only in the plugin settings (Monthly budget); a "Spent so far this month" box on the panel corrects the total. `/farm-settings` is gone. A reported limit hides the budget bar.
It is an estimate: Claude Code's cost figures, this computer's chats with the plugin only, restarts on the 1st (which may differ from the real reset day). Chats from before 0.5.1 count from then on, unless begun this month and reopened.
Total is kept in the plugin store key `spend` (`hooks/ui-kit/budget.mjs`).
Not tried on a real organization account.
