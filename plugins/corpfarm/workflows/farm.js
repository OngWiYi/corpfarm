export const meta = {
  name: 'farm',
  description: 'Goal note to result, plan, built work, gates and a final verdict',
  phases: [{ title: 'Level 1' }, { title: 'Level 2' }, { title: 'Level 3' }, { title: 'Final' }],
}
// args: { goal: 'goals/x.md', dry?: true, maxAgents?: 25, ns?: 'corpfarm:', forceBig?: true (test), arena?: true (3 micromanagers plan, megalord picks one), flat?: true (one dev + one gate, no hierarchy), noMarry?: true (skip the librarian), breakGate?: true (test: the first plan gets an impossible gate), plan?, done? (resume after big sessions) }, or a string 'path [dry]'
const A = typeof args === 'string' ? { goal: args.trim().split(/\s+/)[0], dry: /\bdry\b/.test(args) } : args
const NS = A.ns ?? 'corpfarm:'
const MAX = A.maxAgents ?? 25
// Re-run after review: the note has a ## Feedback section. Every agent here is new (never continued); each edits the files the earlier run left.
const RERUN = A.rerun ? ` This is a re-run after review: the note's ## Feedback section holds the changes the user wants; the consolidated goal the user accepted is: ${A.restated ?? '(see the note)'}. Read the earlier result in the repo and edit the files it left; never rebuild them.` : ''
const OVERTURNED = ` The user gave feedback (the note's ## Feedback section): update every existing .marryhut/ note the feedback overturned so it states the new fact; never leave the old one.`
const ROLES = ['dev', 'qa', 'ui', 'security']
let used = 0
let isCapped = false

// One door for every agent: counts them and refuses past the cap.
const call = (prompt, o) => {
  if (used >= MAX) { isCapped = true; throw new Error('maxAgents') }
  used++
  const { type, ...rest } = o
  return agent(prompt, { ...rest, label: o.label ?? type, ...(type ? { agentType: NS + type } : {}) })
}
const obj = (properties, required) => ({ type: 'object', properties, required: required ?? Object.keys(properties) })
const strs = { type: 'array', items: { type: 'string' } }
const TASK = obj({
  id: { type: 'string' }, role: { type: 'string', enum: ROLES }, size: { type: 'string', enum: ['small', 'big'] }, prompt: { type: 'string' }, files: strs, gate: { type: 'string' },
})
const PLAN = obj({ waves: { type: 'array', items: { type: 'array', items: TASK } } })
const DECISION = obj({ vision: { type: 'string' }, result: { type: 'string' }, checks: strs, goals: { type: 'array', items: obj({ id: { type: 'string' }, goal: { type: 'string' }, checks: strs }) }, waves: PLAN.properties.waves })
const WORK = obj(
  { status: { type: 'string', enum: ['done', 'blocked', 'failed'] }, note: { type: 'string' }, accuse: obj({ role: { type: 'string' }, fault: { type: 'string' } }) },
  ['status', 'note'],
)
const GATE = obj({ exit: { type: 'number' }, tail: { type: 'string' } })
const FINAL = obj({ pass: { type: 'boolean' }, failing: strs })
const FAULTS = obj({ faults: { type: 'array', items: obj({ target: { type: 'string' }, quote: { type: 'string' } }) } })
const STRIKE = obj({ n: { type: 'number' } })
const PICK = obj({ pick: { type: 'number' }, why: { type: 'string' } })

// Checks the plan in code, not prose. Returns a list of problems.
const overlaps = (a, b) => a === b || a.startsWith(b.endsWith('/') ? b : b + '/') || b.startsWith(a.endsWith('/') ? a : a + '/')
function lintPlan(plan) {
  const problems = [], ids = new Set()
  if (!plan.waves.length) problems.push('no tasks')
  plan.waves.forEach((wave, w) => {
    wave.forEach((t, i) => {
      if (ids.has(t.id)) problems.push(`duplicate id ${t.id}`)
      ids.add(t.id)
      if (!t.gate.trim()) problems.push(`${t.id}: no gate command`)
      if (/\bgit\b/.test(t.gate)) problems.push(`${t.id}: gate must test the result, not git state`)
      if (!t.files.length) problems.push(`${t.id}: no files`)
      wave.slice(i + 1).forEach(u => {
        if (t.files.some(a => u.files.some(b => overlaps(a, b)))) problems.push(`wave ${w + 1}: ${t.id} and ${u.id} touch the same files`)
      })
    })
  })
  // A chain of one-task waves all inside one folder is one task in disguise.
  if (plan.waves.length > 1 && plan.waves.every(w => w.length === 1)) {
    const dirs = new Set(plan.waves.flat().flatMap(t => t.files.map(f => f.slice(0, f.lastIndexOf('/')))))
    if (dirs.size === 1) problems.push('one-task waves in one folder: merge them into one task')
  }
  return problems
}

// The commands of the note that no goal took on. In code, so a split cannot quietly drop part of the goal.
const bare = c => c.replace(/`/g, '').replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+/g, ' ').trim()
const uncovered = d => {
  const taken = d.goals.flatMap(g => g.checks.map(bare))
  return d.checks.filter(c => !/^\s*-?\s*eyes:/.test(c) && !taken.some(t => t.includes(bare(c)) || bare(c).includes(t)))
}

async function main() {
  if (A.flat) {
    const w = await call(`Goal note: ${A.goal}. Build it. Touch only what the goal needs.${RERUN}`, { type: 'dev', schema: WORK })
    const g = await call(
      `Read the note ${A.goal} with sed. Run from the repo root every backtick command under "## Done when" (skip lines starting eyes:). exit is 0 only if all exit 0, else the first non-zero. tail is the last 15 lines.`,
      { type: 'gate', schema: GATE },
    )
    const shelved = A.rerun && g.exit === 0 && !A.noMarry
      ? await call(`Goal note: ${A.goal}. It passed.${OVERTURNED}`, { type: 'marry', schema: obj({ changed: { type: 'string' } }) }).catch(() => null)
      : null
    return { pass: g.exit === 0, flat: true, note: w.note, tail: g.tail, shelved, agents: used }
  }
  let arena = null, decision = A.decision, plan = A.plan, results = A.done ?? []
  if (!plan) {
    phase('Level 1')
    // Megalord splits the end goal into smaller goals; the backstabber judges the split. The evidence is checked in code.
    let why = '', best = null
    for (let round = 0; round < 2; round++) {
      decision = await call(
        `Goal note: ${A.goal}. First write vision: the end goal exaggerated to its boldest outcome a user would feel, max 30 words, outcome only, never how, never a new check. Then split THAT vision into 1 to 4 smaller goals; every goal sentence carries the vision's ambition that can be built apart. Each has an id, one sentence, and its own checks (commands from the note's Done-when, never new scope). A goal that lives in one area stays ONE goal; then also write its plan in waves (per task: one role, a prompt of max 60 words, the files, one gate, size). With several goals leave waves empty: a micromanager plans each. checks is the note's whole Done-when. ${why}${RERUN}`,
        { type: 'megalord', schema: DECISION },
      )
      const judged = await call(
        `Judge megalord's split of ${A.goal}. A fault is: a check not in the note's Done-when, a Done-when check no goal covers, or two goals that overlap. Quote the faulty text exactly from the decision, or return no faults. Decision: ${JSON.stringify(decision)}`,
        { type: 'backstabber', label: 'backstabber judges megalord', schema: FAULTS },
      )
      const valid = judged.faults.filter(f => JSON.stringify(decision).includes(f.quote))
      const missed = uncovered(decision)
      const faults = [...missed.map(c => `no goal covers: ${c}`), ...valid.map(f => f.quote)]
      if (!best || missed.length < best.missed.length || (missed.length === best.missed.length && faults.length < best.faults)) best = { decision, missed, faults: faults.length }
      if (!faults.length) break
      why = `Your last split: ${JSON.stringify(decision)}. Faults: ${faults.join('; ')}. Fix exactly these and keep every other goal and check as it was.`
      log(`megalord split rejected: ${why}`)
    }
    // The better of the two splits counts, never just the last one; a check nobody covers means a wrong build.
    decision = best.decision
    if (best.missed.length) return { stopped: 'the split leaves checks no goal covers', uncovered: best.missed, agents: used }
    if (!decision.checks.length || !decision.goals.length) return { stopped: 'megalord gave no checks or goals', agents: used }

    phase('Level 2')
    // One micromanager per smaller goal, in parallel. Each defines the plan and gives every task to a worker.
    const planFor = async g => {
      let hint = ''
      for (let round = 0; round < 3; round++) {
        const p = await call(
          `Goal note: ${A.goal}. Vision: ${decision.vision ?? ''}. Your goal ${g.id}: ${g.goal}. Its checks: ${JSON.stringify(g.checks)}. Prefix every task id with "${g.id}-". ${hint}${RERUN}`,
          { type: 'micromanager', label: `micromanager ${g.id}`, schema: PLAN },
        )
        const bad = lintPlan(p)
        if (!bad.length) return p
        hint = `Your last plan was rejected: ${bad.join('; ')}. Fix exactly these.`
        log(`plan ${g.id} rejected: ${bad.join('; ')}`)
      }
      return null
    }
    let plans
    // Micromanagers are for big goals only: one goal that megalord already planned (and that passes the lint) needs none.
    const own = decision.goals.length === 1 && decision.waves.length > 0 && !lintPlan(decision).length
    if (own && !A.arena) {
      plans = [{ waves: decision.waves }]
    } else if (A.arena && decision.goals.length === 1) {
      const r = await arenaFor(decision.goals[0], decision.vision)
      if (!r) return { stopped: 'arena: no plan passed the lint', agents: used }
      arena = r.arena
      plans = [r.plan]
    } else {
      plans = await parallel(decision.goals.map(g => () => planFor(g)))
      if (plans.some(x => !x)) return { stopped: 'a plan failed the lint 3 times', agents: used }
    }
    plan = mergePlans(plans)
    if (A.dry) {
      const faults = await call(
        `Judge the micromanagers' plan for ${A.goal}. A fault is a task whose gate does not test its own files, or a task that touches files outside its goal. Quote the faulty text exactly from the plan, or return no faults. Plan: ${JSON.stringify(plan)}`,
        { type: 'backstabber', label: 'backstabber judges plan', schema: FAULTS },
      )
      return { dry: true, decision, plan, arena, faults: faults.faults.filter(f => JSON.stringify(plan).includes(f.quote)), agents: used }
    }
    if (A.forceBig) plan.waves.forEach(w => w.forEach(t => { t.size = 'big' }))
    if (A.breakGate) plan.waves.forEach(w => w.forEach(t => { t.gate = 'test -f /nonexistent/never-created.txt' }))
  }

  phase('Level 3')
  let cur = plan, strikes = 0
  for (let attempt = 0; attempt < 3; attempt++) {
    const run = await runWaves(cur)
    results = [...results.filter(x => !run.results.some(y => y.id === x.id)), ...run.results]
    if (run.pending) return { stopped: 'big tasks pending', pending: run.pending, plan: cur, decision, done: results, agents: used }
    const failed = results.filter(x => x.state !== 'pass')
    if (!failed.length || isCapped) break

    // Trouble: who is at fault? Workers accuse, the backstabber judges megalord and the micromanagers, the evidence is checked in code.
    const to = r => (/megalord|goal|check/i.test(r) ? 'megalord' : 'micromanager')
    const acc = results.filter(x => x.accuse).map(x => ({ target: to(x.accuse.role), fault: x.accuse.fault }))
    const stab = await call(
      `Judge megalord and the micromanagers after failed tasks. target is megalord (a wrong split or check) or micromanager (a wrong plan or gate). Quote the faulty text exactly. Decision: ${JSON.stringify(decision)}. Plan: ${JSON.stringify(cur)}. Results: ${JSON.stringify(results)}`,
      { type: 'backstabber', label: 'backstabber judges', schema: FAULTS },
    )
    acc.push(...stab.faults.map(f => ({ target: to(f.target), fault: f.quote })))
    const evidence = JSON.stringify({ decision, cur })
    const valid = acc.filter(a => evidence.includes(a.fault))
    if (!valid.length) break
    log(`valid fault against ${valid.map(v => v.target).join(', ')}: ${valid[0].fault}`)
    // The strike is one shell line, so a cheap gate agent writes it. The count is the file's line count.
    const file = `.marryhut/strikes/${A.goal.split('/').pop()}`
    const safe = valid.map(v => `${v.target}: ${v.fault}`).join(' | ').replace(/[^\w .:,/-]/g, ' ').slice(0, 200)
    const strike = await call(
      `Run this from the repo root and report its output as tail. Fix nothing. Command: mkdir -p .marryhut/strikes && echo "- ${safe}" >> ${file} && wc -l < ${file}`,
      { type: 'gate', label: 'strike', schema: GATE },
    )
    strikes = parseInt(String(strike.tail).trim().split(/\s+/).pop(), 10) || strikes + 1
    if (strikes >= 3) return { stopped: 'three strikes', results, strikes, agents: used }
    cur = await replan(failed, valid)
    if (!cur) return { stopped: 'replan failed the lint', results, strikes, agents: used }
  }
  const failedAfter = results.filter(x => x.state !== 'pass')

  phase('Final')
  let final = { pass: false, failing: failedAfter.map(x => x.id) }
  if (!failedAfter.length && !isCapped) {
    final = await call(
      `Goal note: ${A.goal}. Run each command from the repo root: ${JSON.stringify(decision.checks)}. pass only if every one exits 0. failing lists the ones that did not.`,
      { type: 'megalord', label: 'megalord final', schema: FINAL },
    )
  }
  let shelved = null
  if (final.pass && !A.dry && !A.noMarry && !isCapped) {
    // Marry the librarian files what this run learned into .marryhut/ and rebuilds the map. Nothing new: NONE.
    shelved = await call(
      `Goal note: ${A.goal}. It passed. File anything new this run taught (a decision, a fact, a rule), set the goal note's status to built, add one line to her .marryhut/log.md, rebuild the map.${A.rerun ? OVERTURNED : ''}`,
      { type: 'marry', schema: obj({ changed: { type: 'string' } }) },
    ).catch(() => null)
  }
  return { pass: final.pass, failing: final.failing, strikes, arena, results, shelved, agents: used }
}

// Plans for several goals run side by side where their files do not touch, else one after the other.
function mergePlans(plans) {
  const n = Math.max(...plans.map(p => p.waves.length))
  const side = { waves: Array.from({ length: n }, (_, i) => plans.flatMap(p => p.waves[i] ?? [])) }
  if (!lintPlan(side).length) return side

  return { waves: plans.flatMap(p => p.waves) }
}

// Arena for one goal: three micromanagers plan with different lenses, megalord picks and says why, one idea is grafted in.
async function arenaFor(g, vision) {
  const LENS = [
    'Fewest tasks and fewest files: the smallest plan that meets every check.',
    'Parallel first: as many independent tasks per wave as the files allow.',
    'Risk first: the riskiest or most uncertain task goes first, each with a strict gate.',
  ]
  const cands = (await parallel(LENS.map(lens => async () => {
    let hint = ''
    for (let round = 0; round < 2; round++) {
      const p = await call(`Goal note: ${A.goal}. Vision: ${vision ?? ''}. Your goal ${g.id}: ${g.goal}. Its checks: ${JSON.stringify(g.checks)}. Prefix every task id with "${g.id}-". Your lens: ${lens} ${hint}${RERUN}`, { type: 'micromanager', label: 'micromanager arena', schema: PLAN })
      const bad = lintPlan(p)
      if (!bad.length) return { lens, plan: p }
      hint = `Your last plan was rejected: ${bad.join('; ')}. Fix exactly these.`
    }
    return null
  }))).filter(Boolean)
  if (!cands.length) return null
  // Rubric in code, not prose: gradeable numbers per plan.
  cands.forEach(c => {
    const tasks = c.plan.waves.flat()
    c.score = { tasks: tasks.length, waves: c.plan.waves.length, files: new Set(tasks.flatMap(t => t.files)).size, parallelWidth: Math.max(...c.plan.waves.map(w => w.length)) }
  })
  let pick = 0, why = 'only plan that passed the lint'
  if (cands.length > 1) {
    const v = await call(
      `Goal ${g.id}: ${g.goal}. Pick the plan most likely to meet every check, cheapest first. Use each plan's score (tasks, waves, files, parallelWidth) as the rubric: fewer tasks and waves cost less, more parallelWidth is faster, every task needs a gate that really tests its files. pick is the index (from 0) in this list, why is one sentence: ${JSON.stringify(cands)}`,
      { type: 'megalord', label: 'megalord arena', schema: PICK },
    )
    pick = v.pick >= 0 && v.pick < cands.length ? v.pick : 0
    why = v.why
  }
  const arena = { pick, lens: cands[pick].lens, why, candidates: cands.length, scores: cands.map(c => c.score) }
  log(`arena: plan ${pick + 1} of ${cands.length} (${cands[pick].lens}) - ${why}`)
  let plan = cands[pick].plan
  if (cands.length > 1 && !A.dry) {
    const grafted = await call(
      `Goal note: ${A.goal}. Base plan: ${JSON.stringify(plan)}. Losing plans: ${JSON.stringify(cands.filter((_, i) => i !== pick).map(c => c.plan))}. Fold in at most one idea from the losers that makes the base safer, such as a stricter gate. Change nothing else. If nothing is worth it, return the base unchanged.`,
      { type: 'micromanager', label: 'micromanager graft', schema: PLAN },
    )
    if (!lintPlan(grafted).length) { arena.grafted = JSON.stringify(grafted) !== JSON.stringify(plan); plan = grafted }
  }

  return { plan, arena }
}

// Runs a plan wave by wave. Stops at the first wave with a failed task; big tasks come back as pending.
async function runWaves(plan) {
  const results = []
  for (const [w, all] of plan.waves.entries()) {
    const wave = all.filter(t => !(A.done ?? []).some(d => d.id === t.id && d.state === 'pass'))
    if (!wave.length) continue
    const big = wave.filter(t => t.size === 'big')
    if (big.length) {
      log(`${big.length} big task(s) need their own session: ${big.map(t => t.id).join(', ')}`)
      return { results, pending: big }
    }
    const out = await parallel(wave.map(t => () => runTask(t)))
    results.push(...out.map((r, i) => r ?? { id: wave[i].id, role: wave[i].role, state: 'fail', note: 'agent died or cap hit' }))
    if (isCapped || results.some(r => r.state !== 'pass')) {
      log(`stopped after wave ${w + 1}: ${isCapped ? 'maxAgents' : 'a task failed its gate'}`)
      break
    }
  }
  return { results }
}

// After a valid fault: the micromanager plans only the failed tasks again, smaller, with the fault attached.
async function replan(failed, valid) {
  const next = await call(
    `Goal note: ${A.goal}. Plan again only these failed tasks: ${JSON.stringify(failed.map(f => f.id))}. Valid faults against your last plan: ${JSON.stringify(valid)}. Make the tasks smaller. Fix exactly the faults.`,
    { type: 'micromanager', label: 'micromanager replan', schema: PLAN },
  )

  return lintPlan(next).length ? null : next
}

// One task: worker, then a cheap gate agent runs its command. One retry on a failed gate.
async function runTask(t) {
  const work = extra =>
    call(`Task ${t.id} for goal ${A.goal}: ${t.prompt}. Touch only: ${t.files.join(', ')}. Gate: ${t.gate}. ${extra}${RERUN}`, { type: t.role, label: `${t.role} ${t.id}`, schema: WORK })
  const gate = () =>
    call(`Run this command from the repo root and report its exit code and last 15 lines. Fix nothing. Command: ${t.gate}`, { type: 'gate', label: `gate ${t.id}`, schema: GATE })
  let w = await work(''), g = await gate()
  if (g.exit !== 0) {
    w = await work(`The gate failed (exit ${g.exit}): ${g.tail}. Fix it, once.`)
    g = await gate()
  }
  return { id: t.id, role: t.role, state: g.exit === 0 ? 'pass' : 'fail', note: w.note, accuse: w.accuse, tail: g.tail }
}

try {
  return await main()
} catch (e) {
  if (String(e.message).includes('maxAgents')) return { stopped: 'maxAgents', agents: used }
  throw e
}
