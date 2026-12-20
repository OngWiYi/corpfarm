#!/usr/bin/env python3
"""Mechanical gaps in a goal note. Exit 1 if any. Usage: goal_lint.py goals/<slug>.md"""
import re, sys
from pathlib import Path

text = Path(sys.argv[1]).read_text(encoding="utf-8")
secs = {m.group(1): m.group(2).strip() for m in re.finditer(r"^## ([^\n]+)\n(.*?)(?=^## |\Z)", text, re.S | re.M)}
gaps = []
for s in ("Problem", "Goal", "Done when", "Out of scope"):
    if not secs.get(s):
        gaps.append(f"{s}: empty")
for ln in secs.get("Done when", "").splitlines():
    if ln.startswith("- ") and not (re.search(r"`[^`]+`", ln) or ln.startswith("- eyes:")):
        gaps.append(f"not checkable (add a `command` or 'eyes:'): {ln[2:60]}")
if re.search(r"\b(use|using|implement|via|with a|class|function|table|endpoint)\b", secs.get("Goal", ""), re.I):
    gaps.append("Goal: sounds like HOW, not WHAT")
print("\n".join(gaps) or "NONE")
sys.exit(1 if gaps else 0)
