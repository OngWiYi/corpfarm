#!/usr/bin/env python3
"""The farm's front door: picks the note, keeps the review loop, prints what to do next as one JSON line.
  farm.py go [plan] [note path or words] [dry]   what to run: {workflow, args}, or choose / restate / problems / next
  farm.py done pass|fail [why]                   the run ended: what the user must look at
  farm.py feedback [note]  < text                keep one wanted change, in order, in the note's `## Feedback`
  farm.py accept [note]    < restatement         the user accepted the restated changes: prints what to run
  farm.py accepted [note]                        the user accepted the result: the run is closed
  farm.py status                                 where things stand (a new chat starts here)
In a Claude project, which hands out work itself, go names no workflow: the thread builds, then
  farm.py check [note]                           runs the note's own checks, the only way to a pass there
  farm.py hello                                  the project rules, read at session start; silent anywhere else
Notes: goals/ and plans/, or vault/goals and vault/plans. The run lives in .marryhut/run.json, which the panel reads."""
import contextlib, io, json, re, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True  # the plugin folder is not ours to write in
import marryhut, plan as planlib

ROOT = Path(__file__).resolve().parent.parent
NAME = json.loads((ROOT / ".claude-plugin/plugin.json").read_text(encoding="utf-8"))["name"]
RUN = planlib.HUT / "run.json"
DIRS = {"goal": ("goals", "vault/goals"), "plan": ("plans", "vault/plans")}
BUILD = f"/{NAME}:megafarm"
ASK = "Ask: accept it, or what to change?"
PROJECT = marryhut.PROJECT
SELF = f"python3 -I {Path(__file__).resolve().as_posix()}"


def say(code=0, **out):
    print(json.dumps(out, ensure_ascii=False))
    return code


def note(path):
    fm, steps = planlib.parse(path)
    pending, applied = planlib.feedback_state(path)
    return {"note": Path(path).as_posix(), "kind": "plan" if steps else "goal", "title": fm.get("title") or Path(path).stem,
            "status": fm.get("status", ""), "mode": fm.get("mode", "flat"), "pending": pending, "round": applied}


def notes(kind=None):
    seen = [p for k, ds in DIRS.items() if kind in (None, k) for d in ds for p in sorted(Path(d).glob("*.md"))]
    return [note(p) for p in seen]


def match(found, words):
    return [n for n in found if all(w.lower() in (n["note"] + " " + n["title"]).lower() for w in words)]


def run():
    try:
        return json.loads(RUN.read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        return None


def save(state):
    planlib.HUT.mkdir(exist_ok=True)
    marryhut.keep_local()
    tmp = RUN.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, ensure_ascii=False), encoding="utf-8")
    tmp.replace(RUN)


def set_status(path, value):
    p = Path(path)
    p.write_text(re.sub(r"(?m)^status:.*$", f"status: {value}", p.read_text(encoding="utf-8"), count=1), encoding="utf-8")


def eyes(path):
    return re.findall(r"(?m)^\s*-\s*eyes:\s*(.+)$", Path(path).read_text(encoding="utf-8"))


def short(found):
    return [{"note": n["note"], "title": n["title"]} for n in found]


def pick(words, found):
    """One note, or the exit code of what was said instead."""
    if words and Path(" ".join(words)).is_file():
        return note(" ".join(words))
    found = match(found, words)
    if len(found) == 1:
        return found[0]
    return say(choose=short(found)) if found else None


def go(words):
    dry = "dry" in words
    kind = "plan" if words[:1] == ["plan"] else None
    words = [w for i, w in enumerate(words) if w != "dry" and not (i == 0 and w == "plan")]
    n = pick(words, [x for x in notes(kind) if words or x["status"] == "ready"])
    if isinstance(n, int):
        return n
    if n is None:
        drafts = short(x for x in notes(kind) if x["status"] == "draft")
        return say(1, problems=["no ready note" + (f" matches {' '.join(words)}" if words else "")], drafts=drafts,
                   next=f"/{NAME}:dream to shape a goal, /{NAME}:manifest to shape a plan")
    if n["pending"]:
        return say(restate=n["pending"], note=n["note"], round=n["round"] + 1)
    if n["status"] == "built":
        return say(1, problems=["already built"], note=n["note"], next="Say what to change.")
    if n["status"] != "ready":
        return say(1, problems=[f"status is {n['status'] or 'missing'}, not ready"], note=n["note"],
                   next=f"/{NAME}:{'manifest' if n['kind'] == 'plan' else 'dream'} to finish it")
    if n["kind"] == "plan":
        bad = planlib.lint(*planlib.parse(n["note"]))
        if bad:
            return say(1, problems=bad, note=n["note"], next=f"/{NAME}:manifest to fix it")
    old = run() or {}
    accepted = old.get("accepted") if old.get("note") == n["note"] else None
    if n["round"] > 1 and not accepted:  # another machine or a cleared hut: the note still holds the accepted changes
        _, items = planlib.feedback_items(Path(n["note"]).read_text(encoding="utf-8"))
        accepted = "; ".join(t for _, t, r in items if r == n["round"])
    if PROJECT:
        return build_here(n, accepted, dry)
    if n["kind"] == "plan":
        args = {"plan": n["note"], "root": ROOT.as_posix()}
        if accepted:
            args["accepted"] = accepted
    else:
        args = {"goal": n["note"], ("arena" if n["mode"] == "farm" else "flat"): True}
        if accepted:
            args.update(rerun=True, restated=accepted)
    if dry:
        args["dry"] = True
    else:
        begin(n, accepted)
    return say(workflow=f"{NAME}:{'cultivate' if n['kind'] == 'plan' else 'farm'}", args=args)


def begin(n, accepted):
    (planlib.HUT / "strikes" / (Path(n["note"]).stem + ".md")).unlink(missing_ok=True)  # three strikes are per run
    save({"note": n["note"], "kind": n["kind"], "title": n["title"], "state": "running", "at": int(time.time() * 1000), "round": n["round"], "accepted": accepted})


def build_here(n, accepted, dry):
    """In a project: no workflow and no bosses. The thread builds, the note's own checks decide."""
    out = {"build": n["note"], "kind": n["kind"]}
    if accepted:
        out["accepted"] = accepted
    if dry:
        return say(**out, next="Say in a few lines what you would build and which checks prove it. Ask: build it?")
    begin(n, accepted)
    how = "Build one step, run the check, go on: it halts at the first step that is not there yet." if n["kind"] == "plan" else "Build it, then run the check."
    edit = " Edit the files already there, never rebuild them." if accepted else ""
    return say(**out, check=f"{SELF} check {n['note']}", next=f"Build it yourself in this thread: no Workflow, no farm bosses. Touch only what the note needs.{edit} {how}")


def check(words):
    n = current(words)
    if isinstance(n, int):
        return n
    if n["pending"] or n["status"] not in ("ready", "built"):
        why = f"{len(n['pending'])} changes are not accepted yet" if n["pending"] else f"status is {n['status'] or 'missing'}, not ready"
        return say(1, problems=[why], note=n["note"], next="Build nothing before the user says yes.")
    r = run() or {}
    if r.get("note") != n["note"]:
        begin(n, None)
    if n["kind"] == "plan":
        commands = [s["gate"] for s in planlib.load(n["note"])[1]]
        with contextlib.redirect_stdout(io.StringIO()):
            planlib.cmd_steps(n["note"])
    else:
        text = Path(n["note"]).read_text(encoding="utf-8")
        part = re.search(r"(?ms)^## Done when\n(.*?)(?=^## |\Z)", text)
        lines = [ln for ln in (part.group(1) if part else "").splitlines() if not re.match(r"\s*-\s*eyes:", ln)]
        commands = [c for ln in lines for c in re.findall(r"`([^`]+)`", ln)]
    failing = []
    for i, c in enumerate(commands, 1):
        if n["kind"] == "plan":
            with contextlib.redirect_stdout(io.StringIO()) as said:
                planlib.cmd_gate(n["note"], i)
            got = json.loads(said.getvalue())
            code, tail = got["exit"], got["tail"]
        else:
            code, out = planlib.shell(c)
            tail = "\n".join(out.strip().splitlines()[-planlib.TAIL:])
            if not code and tail.split("\n")[-1].strip().lower() == "fail":
                code = 1  # the goal template allows a command that only prints pass or fail
        if code:
            failing.append({"step": i, "command": c, "exit": code, "tail": tail})
            if n["kind"] == "plan":
                break  # later steps wait for this one
    if failing:
        set_status(n["note"], "ready")
        return say(1, result="fail", failing=failing, next=f"Not done. Fix it and check again. Stuck after 3 tries: {SELF} done fail <why>, then tell the user what failed.")
    if n["kind"] == "plan":
        with contextlib.redirect_stdout(io.StringIO()):
            planlib.cmd_finish(n["note"])
    return finish("pass", "", checks=len(commands))


def done(result, why):
    if PROJECT and result == "pass":
        return check([])  # there only the checks can say pass
    return finish(result, why)


def finish(result, why, **more):
    r = run()
    if not r:
        return say(1, problems=["no run to finish"], next=BUILD)
    if result == "pass" and r["kind"] == "goal":
        set_status(r["note"], "built")
    if result == "pass" and note(r["note"])["status"] != "built":
        return say(1, problems=["the plan is not done: a gate has not exited 0"], next="farm.py done fail <why>")
    look = eyes(r["note"])
    save(dict(r, state="review", result=result, why=why, look=look, pending=0, end=int(time.time() * 1000)))
    if PROJECT and result == "pass":
        more["next"] = f"Commit and push the work with its note. A lasting fact or an overturned one: {NAME}:marry files it first. Show the result and the look lines. {ASK}"
    return say(**{"result": result, "look": look, "next": ASK, **more})


def current(words):
    """The note under review: the one named, else the run's, else the only built one."""
    if words:
        n = pick(words, notes())
    else:
        r = run()
        n = note(r["note"]) if r and Path(r["note"]).is_file() else pick([], [x for x in notes() if x["status"] == "built" or x["pending"]])
    return say(1, problems=["nothing the farm built here"], next="This is not farm work: carry on without the farm.") if n is None else n


def feedback(words, text):
    n = current(words)
    if isinstance(n, int):
        return n
    r = run() or {}
    if r.get("note") == n["note"] and r.get("state") == "running":
        return say(1, problems=["the farm is still building"], next="Wait for the result, then add the change.")
    if not planlib.add_feedback(n["note"], text):
        return say(1, problems=["empty change"])
    if r.get("note") != n["note"]:
        r = {"note": n["note"], "kind": n["kind"], "title": n["title"], "at": int(time.time() * 1000), "round": n["round"], "result": "pass", "why": "", "look": eyes(n["note"])}
    count = len(n["pending"]) + 1
    save(dict(r, state="review", pending=count))
    return say(noted=count, note=n["note"], next='Say "go ahead" to build the changes.')


def accept(words, text):
    n = current(words)
    if isinstance(n, int):
        return n
    text = " ".join(text.split())
    if not n["pending"] or not text:
        return say(1, problems=["no changes waiting" if not n["pending"] else "empty restatement"], note=n["note"])
    planlib.tag_feedback(n["note"])
    set_status(n["note"], "ready")
    save(dict(run() or {}, note=n["note"], accepted=text))
    return go([n["note"]])


def accepted(words):
    n = current(words)
    if isinstance(n, int):
        return n
    if n["pending"]:
        return say(1, problems=[f"{len(n['pending'])} changes are not built yet"], note=n["note"], next='"go ahead" builds them')
    RUN.unlink(missing_ok=True)
    return say(closed=n["note"], next=f"Next idea: /{NAME}:dream")


def hello():
    if PROJECT:
        text = (ROOT / "project.md").read_text(encoding="utf-8")
        print(text.replace("{F}", SELF).replace("{ROOT}", ROOT.as_posix()).replace("{NAME}", NAME).strip())
    return 0


def status():
    r = run()
    ready = short(x for x in notes() if x["status"] == "ready")
    waiting = [{"note": x["note"], "title": x["title"], "changes": x["pending"]} for x in notes() if x["pending"]]
    if r:
        keep = {k: r[k] for k in ("note", "title", "state", "result", "why", "look") if r.get(k)}
        return say(run=keep, waiting=waiting, next=ASK if r["state"] == "review" else BUILD)
    return say(ready=ready, waiting=waiting, built=short(x for x in notes() if x["status"] == "built"), next=BUILD if ready else f"/{NAME}:dream")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    a = sys.argv[1:]
    # `$ARGUMENTS` may arrive as one word
    rest = " ".join(a[1:]).split()
    try:
        if a[:1] == ["go"]:
            sys.exit(go(rest))
        if a[:1] == ["done"] and rest[:1] and rest[0] in ("pass", "fail"):
            sys.exit(done(rest[0], " ".join(rest[1:])))
        if a[:1] == ["check"]:
            sys.exit(check(rest))
        if a[:1] == ["hello"]:
            sys.exit(hello())
        if a[:1] == ["feedback"]:
            sys.exit(feedback(rest, sys.stdin.read()))
        if a[:1] == ["accept"]:
            sys.exit(accept(rest, sys.stdin.read()))
        if a[:1] == ["accepted"]:
            sys.exit(accepted(rest))
        if a[:1] == ["status"]:
            sys.exit(status())
    except FileNotFoundError as e:
        sys.exit(say(1, problems=[f"not found: {e.filename}"]))
    print(__doc__)
    sys.exit(2)
