#!/usr/bin/env python3
"""Knowledge base tools for .marryhut/ (plain markdown; Obsidian-friendly when Obsidian is there).
  marryhut.py index        rebuild .marryhut/INDEX.md (the map), print gaps, exit 1 if any
  marryhut.py find <words...>   top 5 notes by title, description, tags, path (cheap: read these, not the folder)
The hut (.marryhut/) is Marry's own, local only: index adds it to .git/info/exclude and writes the map there. Notes live in vault/ if it exists (committed) or in a Claude project, else in the hut.
Frontmatter per note: title, description (one line), type, tags (comma list). Notes stay under 2.8 KB.
Obsidian mode (links as [[name]]) when .marryhut/.obsidian exists or the `obsidian` CLI is on PATH; else relative markdown links."""
import os, re, shutil, subprocess, sys
from pathlib import Path

# The hut is Marry's own folder: local only, never committed. It holds the map (INDEX.md) and her log.md.
HUT = Path(".marryhut")
# The notes she keeps: an existing vault/ (a committed knowledge base) wins, else the hut itself.
# In a Claude project each thread gets a fresh machine: only committed notes last, so there it is always vault/.
PROJECT = os.environ.get("CLAUDE_CODE_PROJECTS_SESSION") == "1"
ROOT = Path("vault") if PROJECT or Path("vault").is_dir() else HUT
SKIP = {"goals", "strikes"}  # work files, not knowledge
MAX = 2800
EXEMPT = {"INDEX", "status", "log"}  # the map, the history and her filing log


def meta(p):
    t = p.read_text(encoding="utf-8")
    m = re.match(r"---\n(.*?)\n---", t, re.S)
    d = {}
    for ln in (m.group(1).splitlines() if m else []):
        k, _, v = ln.partition(":")
        d[k.strip()] = v.strip().strip('"')
    return d, t


def notes():
    return sorted(p for p in ROOT.rglob("*.md") if p.stem not in ("INDEX", "log") and not SKIP & set(p.relative_to(ROOT).parts[:-1]))


def desc(d, t):
    # The note's own description, else its first body line (older notes have none).
    if d.get("description"):
        return d["description"]
    body = re.sub(r"^---\n.*?\n---\n?", "", t, count=1, flags=re.S)
    for ln in body.splitlines():
        ln = ln.strip().lstrip("#").strip()
        if ln:
            return ln[:90]
    return ""


def obsidian():
    return (ROOT / ".obsidian").exists() or shutil.which("obsidian") is not None


def link(p, title):
    return f"[[{p.stem}]]" if obsidian() else f"[{title}]({p.relative_to(HUT.parent).as_posix()})"


def keep_local():
    # Local only: list the folder in .git/info/exclude (never committed, no tracked .gitignore touched).
    try:
        ex = Path(subprocess.run(["git", "rev-parse", "--git-path", "info/exclude"], capture_output=True, text=True, check=True).stdout.strip())
        ex.parent.mkdir(parents=True, exist_ok=True)
        have = ex.read_text(encoding="utf-8") if ex.exists() else ""
        add = [e for e in (HUT.name + "/",) if e not in have.splitlines()]
        if add:
            ex.write_text(have + ("" if have.endswith("\n") or not have else "\n") + "\n".join(add) + "\n", encoding="utf-8")
    except Exception:
        pass  # not a git repo: nothing to exclude


def index():
    keep_local()
    gaps, groups = [], {}
    stems = {p.stem for p in notes()}
    for p in notes():
        d, t = meta(p)
        rel = p.relative_to(ROOT)
        if p.stat().st_size > MAX and p.stem not in EXEMPT:
            gaps.append(f"too big ({p.stat().st_size} B): {rel}")
        if ROOT == HUT and p.stem not in EXEMPT and not d.get("description"):
            gaps.append(f"no description: {rel}")
        for w in re.findall(r"\[\[([^\]|#]+)", t):
            if w.strip() not in stems:
                gaps.append(f"dead link in {rel}: [[{w}]]")
        for w in re.findall(r"\]\(([^)#\s]+\.md)\)", t):
            if not (p.parent / w).exists():
                gaps.append(f"dead link in {rel}: {w}")
        title = d.get("title") or p.stem
        line = f"- {link(p, title)} — {desc(d, t)}" + (f" `{d['type']}`" if d.get("type") else "")
        groups.setdefault(rel.parent.as_posix(), []).append(line)
    out = ["---", "title: Map", "description: Every note, one line each. Use `marryhut.py find` first.", "type: map", "---", "# Map"]
    for g in sorted(groups):
        out += ["", f"## {'root' if g == '.' else g}", *groups[g]]
    HUT.mkdir(exist_ok=True)
    (HUT / "INDEX.md").write_text("\n".join(out) + "\n", encoding="utf-8")
    print("\n".join(gaps) if gaps else "NONE")
    return 1 if gaps else 0


def find(words):
    ws = [w.lower() for w in words]
    scored = []
    for p in notes():
        d, t = meta(p)
        hay = {"title": d.get("title", p.stem), "description": desc(d, t), "tags": d.get("tags", ""), "path": p.as_posix()}
        s = sum(w in hay["title"].lower() for w in ws) * 3 + sum(w in hay["tags"].lower() for w in ws) * 2 + sum(w in hay["description"].lower() for w in ws) * 2 + sum(w in hay["path"].lower() for w in ws)
        if s:
            scored.append((s, p, desc(d, t)))
    for s, p, dsc in sorted(scored, key=lambda x: (-x[0], str(x[1])))[:5]:
        print(f"{p}  {dsc[:90]}")
    return 0 if scored else 1


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "index"
    if cmd == "index":
        ROOT.mkdir(exist_ok=True)
        sys.exit(index())
    if cmd == "find":
        sys.exit(find(sys.argv[2:]))
    print(__doc__)
    sys.exit(2)
