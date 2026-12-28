export const meta = {
  name: 'cultivate',
  description: 'Plan note to built steps: a worker per step, its gate, bounded replanning, halt at the first step that still fails',
  phases: [{ title: 'Check' }, { title: 'Steps' }, { title: 'File' }],
}
// args: { plan: 'plans/x.md', root: '<plugin root>', ns?: 'corpfarm:', dry?: true, maxAgents?: 25, noMarry?: true, done?: [{n, state:'pass'|'fail'}] (resume after big steps), forceBig?: true (test), accepted?: '<the consolidated goal the user accepted>' (required when the note has pending feedback) }, or a string 'path [dry]'
const A = typeof args === 'string' ? { plan: args.trim().split(/\s+/)[0], dry: /\bdry\b/.test(args) } : args
const NS = A.ns ?? 'corpfarm:'
const MAX = A.maxAgents ?? 25
const MAX_STRIKES = 3
let used = 0
let isCapped = false

// One door for every agent: counts them and refuses past the cap.
const call = (prompt, o) => {
  if (used >= MAX) { isCapped = true; throw new Error('maxAgents') }
  used++
  return agent(prompt, { label: o.label ?? o.type, agentType: NS + o.type, schema: o.schema })
}
const obj = (properties, required) => ({ type: 'object', properties, required: required ?? Object.keys(properties) })
const strs = { type: 'array', items: { type: 'string' } }
const WORK = obj({ status: { type: 'string', enum: ['done', 'blocked', 'failed'] }, note: { type: 'string' } })
const RUN = obj({ exit: { type: 'number' }, out: { type: 'string' } })
const NOTES = obj({ gaps: strs })
const FAULTS = obj({ faults: { type: 'array', items: obj({ quote: { type: 'string' } }) } })
const REPLACE = obj({ steps: { type: 'array', items: obj({ title: { type: 'string' }, owner: { type: 'string', enum: ['dev', 'qa', 'ui', 'security', 'gate'] }, gate: { type: 'string' }, size: { type: 'string', enum: ['small', 'big'] }, body: { type: 'string' } }) } })

// utf-8 bytes as hex, so a replacement can travel through one shell word.
const hex = s => unescape(encodeURIComponent(s)).split('').map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('')
const lastJson = out => JSON.parse(String(out).trim().split('\n').pop())

async function main() {
  if (!A.plan || !A.root) return { stopped: 'needs args plan and root' }
  const q = s => `"${s}"`
  const py = `python3 -I ${q(A.root + '/scripts/plan.py')}`
  // plan.py holds all the logic (state, gate, verdict); a cheap gate agent only runs its one command and relays the exit code.
  const sh = (label, command) =>
    call(`Run this command from the repo root and report its exit code as exit and its whole output as out. Fix nothing. Command: ${command}`, { type: 'gate', label, schema: RUN })

  phase('Check')
  const first = await sh('check plan', `${py} steps ${q(A.plan)} ${A.dry ? 'dry' : A.done ? 'keep' : ''}`)
  if (first.exit !== 0) return { stopped: 'plan is not runnable', problems: first.out, done: false, agents: used }
  const plan = lastJson(first.out)
  if (A.forceBig) plan.steps.forEach(s => { s.size = 'big' })

  // Feedback from a review: nothing is built until the user accepted the restated goal. A big-steps resume (done) is the same round, already accepted.
  let round = plan.round ?? 1
  let rework = ''
  if (!A.dry && !A.done && plan.feedback?.length) {
    if (!String(A.accepted ?? '').trim()) return { stopped: 'feedback not accepted', feedback: plan.feedback, done: false, agents: used }
    round = JSON.parse((await sh('accept feedback', `${py} accept ${q(A.plan)}`)).out.trim().split('\n').pop()).round
  }
  if (A.accepted && round > 1) {
    // A re-run: every agent below is new. Each gets the consolidated goal and edits the files the earlier round left.
    rework = ` This is round ${round}: review feedback on an earlier build. Consolidated goal, accepted by the user: ${A.accepted} The earlier round's files are in the repo: edit them, do not rebuild them.`
  }

  if (A.dry) {
    // Dry run: no worker, no gate, no state. The lead and the auditor read the plan; their quotes are checked in code.
    const [lead, aud] = await parallel([
      () => call(`Plan note ${A.plan}. Check the steps cover the outcome.${rework}`, { type: 'krisj', schema: NOTES }),
      () => call(`Judge the plan ${A.plan}. Plan: ${JSON.stringify(plan.steps)}`, { type: 'tea-cup', label: 'tea-cup judges', schema: FAULTS }),
    ])
    const text = JSON.stringify(plan.steps)
    return { dry: true, plan: plan.steps, uncovered: (lead?.gaps ?? []).filter(g => g.trim() && g.trim() !== 'NONE'), faults: (aud?.faults ?? []).filter(f => text.includes(f.quote)), agents: used }
  }

  phase('Steps')
  const steps = plan.steps.map(s => ({ ...s }))
  const done = A.done ?? []
  const ran = []
  let halted = null, at = null, strikes = 0, pending = null, stopped = null
  const renumber = () => steps.forEach((s, i) => { s.n = i + 1 })
  try {
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i]
      at = s.n
      const prior = done.find(d => d.n === s.n)
      if (s.state === 'passed' || prior?.state === 'pass') { ran.push({ n: s.n, title: s.title, owner: s.owner, gate: s.gate, exit: 0, note: 'passed earlier' }); continue }
      // A big step is its own session: the skill starts it and calls this workflow again with done.
      if (s.size === 'big' && !prior) {
        pending = steps.slice(i).filter(x => x.size === 'big' && !done.some(d => d.n === x.n)).map(x => ({ n: x.n, title: x.title, owner: x.owner, gate: x.gate, body: x.body }))
        log(`${pending.length} big step(s) need their own session: ${pending.map(x => x.n).join(', ')}`)
        break
      }
      let exit, out, note
      if (prior) {
        exit = 1; out = 'the session for this big step ended with its gate failing'; note = 'big step failed'
      } else {
        await sh(`running ${s.n}`, `${py} mark ${q(A.plan)} ${s.n} running`)
        // A gate-owned step is only its gate: there is no work to hand out.
        const work = extra => s.owner === 'gate'
          ? { status: 'done', note: 'gate only' }
          : call(`Step ${s.n} of plan ${A.plan}: ${s.title}. ${s.body} Do this step only. Gate: ${s.gate}.${rework} ${extra}`, { type: s.owner, label: `${s.owner} step ${s.n}`, schema: WORK })
        const gate = () => sh(`gate ${s.n}`, `${py} gate ${q(A.plan)} ${s.n}`)
        let w = await work(''), g = await gate()
        if (g.exit !== 0 && s.owner !== 'gate') {
          w = await work(`The gate failed (exit ${g.exit}): ${g.out}. Fix it, once.`)
          g = await gate()
        }
        exit = g.exit; out = g.out; note = w.note
      }
      if (exit === 0) { ran.push({ n: s.n, title: s.title, owner: s.owner, gate: s.gate, exit, note }); continue }

      // Still failing: one strike, then the momager replaces this step with smaller ones or a corrected gate, up to the strike limit.
      const reason = `step ${s.n} ${s.title}: gate exited ${exit}: ${out}`
      const k = await sh(`strike ${s.n}`, `${py} strike ${q(A.plan)} ${q(reason.replace(/["`$\\]/g, ' ').slice(0, 200))}`)
      strikes = parseInt(String(k.out).trim().split(/\s+/).pop(), 10) || strikes + 1
      ran.push({ n: s.n, title: s.title, owner: s.owner, gate: s.gate, exit, note, out, replanned: strikes < MAX_STRIKES })
      if (strikes >= MAX_STRIKES) { halted = s.n; stopped = 'three strikes'; log(`halted at step ${s.n}: three strikes`); break }
      const r = await call(
        `Plan ${A.plan}. Step ${s.n} (${s.owner}) "${s.title}" failed its gate twice. Gate: ${s.gate}. Output: ${String(out).slice(0, 1500)}. Replace it.${rework} The plan: ${JSON.stringify(steps.map(x => ({ n: x.n, title: x.title, owner: x.owner, gate: x.gate })))}`,
        { type: 'momager', label: `replan ${s.n}`, schema: REPLACE },
      )
      const sp = await sh(`splice ${s.n}`, `${py} splice ${q(A.plan)} ${s.n} ${hex(JSON.stringify(r.steps))}`)
      if (sp.exit !== 0) { halted = s.n; stopped = 'replan failed the lint'; log(`halted at step ${s.n}: replan rejected: ${sp.out}`); break }
      steps.splice(i, 1, ...r.steps.map(x => ({ ...x, body: x.body ?? '', size: x.size ?? 'small' })))
      renumber()
      i-- // run the replacement from the same position
      log(`step ${s.n} replanned into ${r.steps.length} step(s), strike ${strikes} of ${MAX_STRIKES}`)
    }
  } catch (e) {
    if (!String(e.message).includes('maxAgents')) throw e
    stopped = 'maxAgents'
    halted = at
    log('stopped: maxAgents')
  }
  if (pending) return { stopped: 'big steps pending', pending, steps: ran, strikes, agents: used }

  phase('File')
  // done is code, not opinion: the state file says every gate exited 0 (a capped run cannot spend an agent to ask).
  let verdict = { done: false }
  if (!isCapped) verdict = lastJson((await sh('finish', `${py} finish ${q(A.plan)}`)).out)
  let shelved = null
  if (!A.noMarry && !isCapped) {
    shelved = await call(
      `Plan ${A.plan} was cultivated${round > 1 ? ` (round ${round}, from review feedback)` : ''}. ${round > 1 ? `The user's feedback overturned earlier results: update the existing notes in .marryhut/ that say otherwise so each states the new fact, never add a copy. Feedback: ${A.accepted}. ` : ''}Run \`${py} report ${q(A.plan)}\` and file its output verbatim, with nothing added or changed, as the note runs/${plan.slug}.md in your notes folder (replace the note if it exists). Add one line to log.md. Then rebuild the map with marryhut.py index.`,
      { type: 'marry', schema: obj({ changed: { type: 'string' } }) },
    ).catch(() => null)
  }
  const isDone = verdict.done === true && !stopped && !halted
  return { done: isDone, round, halted, stopped, strikes, steps: ran, pending: steps.slice(ran.length).map(s => s.n), shelved, agents: used }
}

return await main()
