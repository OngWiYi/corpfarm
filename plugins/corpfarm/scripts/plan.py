#!/usr/bin/env python3
"""Plan note tools for corpfarm (plain markdown, no services).
  plan.py lint <plan>           list what stops the plan running (step without owner or gate, ...); NONE and exit 0 if runnable
  plan.py steps <plan> [keep|dry]  lint, reset .marryhut/plan-state.json, print the steps as one JSON line
                                keep: keep the state of a run in progress (resume after big steps); dry: print only, touch nothing
  plan.py mark <plan> <n> <running|pending>   set a step's state in the state file
  plan.py gate <plan> <n>       run step n's gate, record command and exit code, set passed or failed; exits with the gate's exit code
  plan.py strike <plan> <reason>  record one replan strike in .marryhut/strikes/<slug>.md; print the strike count
  plan.py splice <plan> <n> <hex>  replace step n (note and state) by the steps in hex-encoded JSON [{title, owner, gate, size?, body?}]
  plan.py eyes <plan>           print the note's `eyes:` lines (what a person must look at)
  plan.py report <plan>         print the note Marry files: each step's gate command and exit code
  plan.py finish <plan>         set the plan's status to built only if every gate exited 0; print the verdict as JSON
  plan.py feedback <plan> <hex>   append one change-bearing review message (hex-encoded utf-8) to the note's `## Feedback` section; a built plan goes back to ready
  plan.py accept <plan>         tag the pending feedback with its round number once the user accepted the restatement; print the round as JSON
A plan note: front-matter title and status; steps as `### <n>. <title>` followed by `- owner: <role>` and `- gate: `<command>``, optionally `- size: big` (runs as its own session).
The state file is what the farm UI reads; it lives in the local-only .marryhut/ folder."""
import json, re, shutil, subprocess, sys
from pathlib import Path

HUT = Path(".marryhut")
STATE = HUT / "plan-state.json"
ROSTER = ("dev", "qa", "ui", "security", "gate")
TAIL = 10


def parse(path):
    t = Path(path).read_text(encoding="utf-8").replace("\r\n", "\n")
    m = re.match(r"---\n(.*?)\n---\n?", t, re.S)
    fm = {}
    for ln in (m.group(1).splitlines() if m else []):
        k, _, v = ln.partition(":")
        fm[k.strip()] = v.strip().strip('"')
    steps, cur = [], None
    for ln in t[m.end():].splitlines() if m else t.splitlines():
        h = re.match(r"###\s+(\d+)\.\s+(.*\S)\s*$", ln)
        if h:
            cur = {"n": int(h.group(1)), "title": h.group(2), "owner": "", "gate": "", "size": "small", "body": []}
            steps.append(cur)
        elif re.match(r"#{1,2}\s", ln):
            cur = None
        elif cur is not None:
            o = re.match(r"-\s*owner:\s*(\S+)", ln)
            g = re.match(r"-\s*gate:\s*`(.+)`\s*$", ln)
            z = re.match(r"-\s*size:\s*(\S+)", ln)
            if z:
                cur["size"] = z.group(1).lower()
            elif re.match(r"-\s*eyes:", ln):
                pass
            elif o:
                cur["owner"] = o.group(1).lower()
            elif g:
                cur["gate"] = g.group(1).strip()
            elif ln.strip():
                cur["body"].append(ln.strip())
    return fm, steps


def lint(fm, steps):
    bad = []
    if not fm.get("title"):
        bad.append("no title in the front-matter")
    if not fm.get("status"):
        bad.append("no status in the front-matter")
    if not steps:
        bad.append("no steps (### 1. <title>)")
    for i, s in enumerate(steps, 1):
        if s["n"] != i:
            bad.append(f"step {s['n']} is out of order (expected {i})")
        if not s["owner"]:
            bad.append(f"step {s['n']} has no owner")
        elif s["owner"] not in ROSTER:
            bad.append(f"step {s['n']}: owner {s['owner']} is not one of {'|'.join(ROSTER)}")
        if not s["gate"]:
            bad.append("step %d has no gate (- gate: `command that exits 0`)" % s["n"])
        elif re.search(r"\bgit\b", s["gate"]):
            bad.append(f"step {s['n']}: gate must test the result, not git state")
        if s.get("size", "small") not in ("small", "big"):
            bad.append(f"step {s['n']}: size must be small or big")
    return bad


def load(plan):
    fm, steps = parse(plan)
    bad = lint(fm, steps)
    if bad:
        print("\n".join(bad))
        sys.exit(1)
    return fm, steps


def save(state):
    HUT.mkdir(exist_ok=True)
    tmp = STATE.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, ensure_ascii=False), encoding="utf-8")
    tmp.replace(STATE)


def read_state(plan):
    s = json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else None
    if not s or s.get("plan") != str(plan):
        print("no state for this plan: run `steps` first")
        sys.exit(2)
    return s


FB = "## Feedback"
TAGGED = re.compile(r"^-\s*\(round (\d+)\)\s")


def feedback_items(text):
    """(line index, text, round or None) for each bullet of the Feedback section, in order."""
    lines = text.replace("\r\n", "\n").split("\n")
    out, inside = [], False
    for i, ln in enumerate(lines):
        if re.match(r"##\s", ln):
            inside = ln.strip() == FB
        elif inside and re.match(r"-\s", ln):
            m = TAGGED.match(ln)
            out.append((i, re.sub(r"^-\s*(\(round \d+\)\s)?", "", ln).strip(), int(m.group(1)) if m else None))
    return lines, out


def feedback_state(plan):
    _, items = feedback_items(Path(plan).read_text(encoding="utf-8"))
    pending = [x[1] for x in items if x[2] is None]
    applied = max([x[2] for x in items if x[2]] or [1])
    return pending, applied


def add_feedback(plan, message):
    """Appends one change as one bullet, in order. A built note goes back to ready. Returns the pending count, 0 if empty."""
    msg = re.sub(r"\s+", " ", message).strip()
    if not msg:
        return 0
    t = Path(plan).read_text(encoding="utf-8").replace("\r\n", "\n")
    if not re.search(rf"(?m)^{re.escape(FB)}\s*$", t):
        t = t.rstrip("\n") + f"\n\n{FB}\n"
    lines, items = feedback_items(t)
    at = items[-1][0] + 1 if items else next(i for i, ln in enumerate(lines) if ln.strip() == FB) + 1
    lines.insert(at, "- " + msg)
    t = "\n".join(lines)
    if re.search(r"(?m)^status:\s*built\s*$", t):
        t = re.sub(r"(?m)^status:.*$", "status: ready", t, count=1)
    Path(plan).write_text(t if t.endswith("\n") else t + "\n", encoding="utf-8")
    return len([x for x in items if x[2] is None]) + 1


def tag_feedback(plan):
    """Tags the pending changes with their round, once the user accepted the restatement."""
    lines, items = feedback_items(Path(plan).read_text(encoding="utf-8"))
    pending = [x for x in items if x[2] is None]
    rnd = max([x[2] for x in items if x[2]] or [1]) + 1
    for i, _, _ in pending:
        lines[i] = re.sub(r"^-\s*", f"- (round {rnd}) ", lines[i])
    Path(plan).write_text("\n".join(lines), encoding="utf-8")
    return rnd, [x[1] for x in pending]


def cmd_feedback(plan, hexdata):
    try:
        count = add_feedback(plan, bytes.fromhex(hexdata).decode("utf-8"))
    except ValueError as e:
        print(f"bad feedback data: {e}")
        return 1
    print(json.dumps({"pending": count}) if count else "empty feedback")
    return 0 if count else 1


def cmd_accept(plan):
    rnd, items = tag_feedback(plan)
    print(json.dumps({"round": rnd, "feedback": items}, ensure_ascii=False))
    return 0


def cmd_steps(plan, mode=""):
    fm, steps = load(plan)
    old = json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else None
    keep = mode == "keep" and old and old.get("plan") == str(plan) and [x["n"] for x in old["steps"]] == [s["n"] for s in steps]
    if mode != "dry":
        if keep:
            for x, s in zip(old["steps"], steps):
                x.update(title=s["title"], owner=s["owner"], command=s["gate"])
            save(old)
        else:
            save({"plan": str(plan), "title": fm["title"], "steps": [{"n": s["n"], "title": s["title"], "owner": s["owner"], "state": "pending", "command": s["gate"]} for s in steps]})
    states = {x["n"]: x["state"] for x in old["steps"]} if keep else {}
    pending, applied = feedback_state(plan)
    print(json.dumps({"title": fm["title"], "slug": Path(plan).stem, "feedback": pending, "round": applied, "steps": [{k: s[k] for k in ("n", "title", "owner", "gate", "size")} | {"body": " ".join(s["body"]), "state": states.get(s["n"], "pending")} for s in steps]}, ensure_ascii=False))
    return 0


def cmd_strike(plan, reason):
    d = HUT / "strikes"
    d.mkdir(parents=True, exist_ok=True)
    f = d / (Path(plan).stem + ".md")
    with f.open("a", encoding="utf-8") as h:
        h.write("- " + re.sub(r"\s+", " ", reason).strip()[:200] + "\n")
    print(len(f.read_text(encoding="utf-8").splitlines()))
    return 0


def cmd_eyes(plan):
    t = Path(plan).read_text(encoding="utf-8")
    out = [m.group(1).strip() for m in re.finditer(r"(?m)^\s*-\s*eyes:\s*(.+)$", t)]
    print("\n".join(out) if out else "NONE")
    return 0


def cmd_splice(plan, n, hexdata):
    fm, steps = load(plan)
    try:
        new = json.loads(bytes.fromhex(hexdata).decode("utf-8"))
    except Exception as e:
        print(f"bad replacement data: {e}")
        return 1
    bad = []
    if not isinstance(new, list) or not new:
        bad.append("no replacement steps")
        new = []
    for i, x in enumerate(new, 1):
        x.setdefault("size", "small")
        x.setdefault("body", "")
        if x.get("owner") not in ROSTER:
            bad.append(f"replacement {i}: owner must be one of {'|'.join(ROSTER)}")
        if not str(x.get("gate", "")).strip() or "`" in x["gate"]:
            bad.append(f"replacement {i}: needs one gate command without backticks")
        elif re.search(r"\bgit\b", x["gate"]):
            bad.append(f"replacement {i}: gate must test the result, not git state")
        if not str(x.get("title", "")).strip():
            bad.append(f"replacement {i}: no title")
        if x["size"] not in ("small", "big"):
            bad.append(f"replacement {i}: size must be small or big")
    if n not in [s["n"] for s in steps]:
        bad.append(f"no step {n}")
    if bad:
        print("\n".join(bad))
        return 1
    lines = Path(plan).read_text(encoding="utf-8").replace("\r\n", "\n").split("\n")
    start = next(i for i, ln in enumerate(lines) if re.match(rf"###\s+{n}\.\s", ln))
    end = next((i for i in range(start + 1, len(lines)) if re.match(r"#{1,3}\s", lines[i])), len(lines))
    block = []
    for k, x in enumerate(new):
        block += [f"### {n + k}. {x['title'].strip()}", f"- owner: {x['owner']}", f"- gate: `{x['gate'].strip()}`"]
        if x["size"] == "big":
            block.append("- size: big")
        block += ([str(x["body"]).strip()] if str(x["body"]).strip() else []) + [""]
    shift = len(new) - 1
    tail = [re.sub(r"^(###\s+)(\d+)(\.)", lambda m: f"{m.group(1)}{int(m.group(2)) + shift}{m.group(3)}", ln) for ln in lines[end:]]
    Path(plan).write_text("\n".join(lines[:start] + block + tail), encoding="utf-8")
    if STATE.exists():
        s = json.loads(STATE.read_text(encoding="utf-8"))
        if s.get("plan") == str(plan):
            fresh = [{"n": n + k, "title": x["title"].strip(), "owner": x["owner"], "state": "pending", "command": x["gate"].strip()} for k, x in enumerate(new)]
            s["steps"] = [x for x in s["steps"] if x["n"] < n] + fresh + [dict(x, n=x["n"] + shift) for x in s["steps"] if x["n"] > n]
            save(s)
    print(json.dumps({"replaced": n, "with": len(new)}))
    return 0


def step_of(state, n):
    for x in state["steps"]:
        if x["n"] == n:
            return x
    print(f"no step {n}")
    sys.exit(2)


def cmd_mark(plan, n, value):
    if value not in ("running", "pending"):
        print("state must be running or pending")
        return 2
    s = read_state(plan)
    step_of(s, n)["state"] = value
    save(s)
    return 0


def shell(command):
    # Bash when there is one (so a gate means the same on every machine), else the platform shell.
    b = shutil.which("bash")
    try:
        r = subprocess.run([b, "-c", command] if b else command, shell=not b, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=1800)
        return r.returncode, (r.stdout + r.stderr)
    except subprocess.TimeoutExpired:
        return 124, "gate timed out after 1800 s"


def cmd_gate(plan, n):
    s = read_state(plan)
    x = step_of(s, n)
    code, out = shell(x["command"])
    tail = "\n".join(out.strip().splitlines()[-TAIL:])
    x.update(state="passed" if code == 0 else "failed", exit=code, gate={"passed": code == 0})
    save(s)
    print(json.dumps({"step": n, "exit": code, "tail": tail}, ensure_ascii=False))
    return 0 if code == 0 else (code if 0 < code < 256 else 1)


def cmd_report(plan):
    s = read_state(plan)
    slug = Path(plan).stem
    st = s["steps"]
    ok = sum(x["state"] == "passed" for x in st)
    failed = next((x for x in st if x["state"] == "failed"), None)
    if ok == len(st):
        verdict = "done: every gate exited 0"
    elif failed:
        verdict = f"halted at step {failed['n']}: its gate exited {failed['exit']}; later steps stayed pending, the plan is not done"
    else:
        verdict = "not finished: some steps never ran, the plan is not done"
    out = ["---", f'title: "Plan run: {s["title"]}"', f'description: "Gate results of cultivating plans/{slug}.md: {ok} of {len(st)} steps passed"', "type: fact", f"tags: plan, cultivate, {slug}", "---",
           f"Plan {Path(plan).as_posix()}. Result: {verdict}.", ""]
    for x in st:
        code = x.get("exit")
        out.append(f"{x['n']}. {x['state']} - {x['title']} ({x['owner']}) - gate `{x['command'][:160]}` - exit {'not run' if code is None else code}")
    print("\n".join(out))
    return 0


def cmd_finish(plan):
    s = read_state(plan)
    st = s["steps"]
    passed = sum(x["state"] == "passed" for x in st)
    failed = next((x["n"] for x in st if x["state"] == "failed"), None)
    done = passed == len(st)
    if done:
        p = Path(plan)
        t = p.read_text(encoding="utf-8")
        p.write_text(re.sub(r"(?m)^status:.*$", "status: built", t, count=1), encoding="utf-8")
    print(json.dumps({"done": done, "passed": passed, "total": len(st), "failed": failed}))
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    a = sys.argv[1:]
    try:
        if len(a) == 2 and a[0] == "lint":
            fm, steps = parse(a[1])
            bad = lint(fm, steps)
            print("\n".join(bad) if bad else "NONE")
            sys.exit(1 if bad else 0)
        if len(a) in (2, 3) and a[0] == "steps" and (len(a) == 2 or a[2] in ("keep", "dry")):
            sys.exit(cmd_steps(a[1], a[2] if len(a) == 3 else ""))
        if len(a) == 2 and a[0] in ("report", "finish", "eyes"):
            sys.exit({"report": cmd_report, "finish": cmd_finish, "eyes": cmd_eyes}[a[0]](a[1]))
        if len(a) == 2 and a[0] == "accept":
            sys.exit(cmd_accept(a[1]))
        if len(a) == 3 and a[0] == "feedback":
            sys.exit(cmd_feedback(a[1], a[2]))
        if len(a) >= 3 and a[0] == "strike":
            sys.exit(cmd_strike(a[1], " ".join(a[2:])))
        if len(a) == 4 and a[0] == "splice" and a[2].isdigit():
            sys.exit(cmd_splice(a[1], int(a[2]), a[3]))
        if len(a) == 4 and a[0] == "mark" and a[2].isdigit():
            sys.exit(cmd_mark(a[1], int(a[2]), a[3]))
        if len(a) == 3 and a[0] == "gate" and a[2].isdigit():
            sys.exit(cmd_gate(a[1], int(a[2])))
    except FileNotFoundError as e:
        print(f"not found: {e.filename}")
        sys.exit(2)
    print(__doc__)
    sys.exit(2)
