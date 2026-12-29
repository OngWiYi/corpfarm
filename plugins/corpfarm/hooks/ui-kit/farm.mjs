// The farm view: only the farm at work, or the result waiting for the user. Pure.
//   run     .marryhut/run.json  { kind: goal|plan, title, state: running|review, at, end?, result?, why?, look?, pending? } | null
//   workers [{ id, role, task, state: run|done|fail|stop, at, end?, run? }]  (run = workflow run id, or 'child')
//   loop    { on, turns, since } | null   (megaloop: consumers play, tickets, plan, build)
//   plan    { title, steps: [{ title, owner, state: pending|running|passed|failed, gate?: { passed } }] } | null

const PLANNERS = ['megalord', 'micromanager', 'backstabber']
const CHECKERS = ['gate', 'strike']
const BUILDERS = ['dev', 'qa', 'ui', 'security', 'music', 'graphic']
const STEP_LABELS = ['check', 'accept', 'running', 'replan', 'splice', 'finish', 'krisj', 'tea-cup', 'momager', 'marry', 'reporter']
const ROLES = new Set(['toxic-queen', ...PLANNERS, ...CHECKERS, ...BUILDERS, ...STEP_LABELS])
const PLAYERS = ['farm-consumer', 'reporter', 'marry']
const QUIET_MS = 120000 // a run with nobody at work for this long is not shown

const clip = (s, n) => (s.length > n ? s.slice(0, Math.max(0, n - 1)) + '…' : s)
const plural = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`
const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Farm workers only: ordinary subagents and other workflows are not the farm. */
export const farmWorkers = (workers) => (Array.isArray(workers) ? workers : []).filter((w) => w.run && ROLES.has(w.role))

/** The latest worker per role and task, in first-seen order: a retry replaces the failure it fixed. */
export function latest(workers) {
  const by = new Map()
  for (const w of workers) by.set(`${w.role} ${w.task}`, w)
  return [...by.values()]
}

// A gate with a task checks that one task: still building. The bare gate and megalord's final look are the check.
const stageOf = (w) => (w.task === 'final' || (w.role === 'gate' && !w.task) ? 2 : PLANNERS.includes(w.role) ? 0 : 1)

// Who sits where. Workflow steps that are a gate or momager under another label take that seat.
const SEAT = { check: 'gate', accept: 'gate', running: 'gate', splice: 'gate', finish: 'gate', strike: 'gate', replan: 'momager' }
const FIELD = ['dev', 'qa', 'ui', 'music', 'graphic', 'security', 'gate']
const DREAM = ['Dream', ['toxic-queen']]
const GOAL_CREW = [DREAM, ['Level 1, the result', ['megalord', 'marry']], ['Level 2, the control', ['micromanager', 'backstabber', 'reporter']], ['Level 3, the field', FIELD]]
const PLAN_CREW = [['Level 1, the result', ['krisj', 'marry']], ['Level 2, the control', ['momager', 'tea-cup']], ['Level 3, the field', FIELD]]
const LOOP_CREW = [['Players', ['farm-consumer']], ...GOAL_CREW]
const CORE = ['toxic-queen', 'megalord', 'marry', 'micromanager', 'backstabber', 'krisj', 'momager', 'tea-cup', 'dev', 'qa', 'ui', 'security', 'gate']

/** The levels: each seat that worked in this run, with its true state, and the names of those resting. */
function levelsOf(crew, workers, now, extras) {
  const seated = workers.map((w) => ({ ...w, role: SEAT[w.role] ?? w.role }))
  const row = (w, name, count) => ({ name, task: w.task ?? '', state: w.state, count, time: clock((w.end ?? now) - w.at) })
  return crew.map(([name, roles]) => {
    const seats = [], resting = []
    for (const role of roles) {
      const ws = seated.filter((w) => w.role === role)
      if (role === 'farm-consumer') { ws.forEach((w, i) => seats.push(row(w, `player ${i + 1}`, 1))); if (!ws.length) resting.push('players'); continue }
      if (!ws.length) { if (CORE.includes(role) || extras.includes(role)) resting.push(role); continue }
      const live = ws.filter((w) => w.state === 'run')
      // Working wins; else a failure nobody has fixed; else the last one.
      seats.push(row(live.at(-1) ?? latest(ws).filter((w) => w.state === 'fail').at(-1) ?? ws.at(-1), role, live.length || 1))
    }
    return { name, seats, resting }
  }).filter((l) => l.seats.length || l.resting.length)
}

/** Helpers finished and at work. How many are still to come is unknown, so no "x of y". */
const count = (all) => ({ done: all.filter((w) => w.state === 'done' || w.state === 'fail').length, failed: all.filter((w) => w.state === 'fail').length, total: all.filter((w) => w.state !== 'stop').length, unit: 'helper' })

/**
 * What the panel shows, or null when no farm is at work and no result waits.
 * { kind, state: running|review, title, tone, badge, time, done, total, unit, stages, rows: [{ text, tone }],
 *   levels: [{ name, seats: [{ name, task, state, count, time }], resting: [name] }], ask, actions }
 * extras: the roles only this plugin has
 */
export function activeFarm({ run = null, workers = [], plan = null, loop = null, extras = [], now = 0 } = {}) {
  const all = Array.isArray(workers) ? workers : []
  const isRunning = run?.state === 'running'
  // A result on show keeps its own workers to itself: anything newer is other work, under its own name.
  const since = isRunning ? run.at - 5000 : run ? (run.end ?? run.at) : 0
  const mine = farmWorkers(all).filter((w) => w.at >= since)
  const live = mine.filter((w) => w.state === 'run')
  const isActive = (list, from) => list.some((w) => w.state === 'run') || (from > 0 && now - from < QUIET_MS)
  const lastSign = (list) => Math.max(0, ...list.map((w) => w.end ?? w.at))
  if (isRunning && isActive(mine, Math.max(run.at, lastSign(mine)))) {
    const time = clock(now - run.at)
    return run.kind === 'plan' && plan ? planView(run, plan, time, levelsOf(PLAN_CREW, mine, now, extras)) : goalView(run.title, mine, live, time, levelsOf(GOAL_CREW, mine, now, extras))
  }
  if (loop?.on) {
    const turn = all.filter((w) => w.at >= Math.max(loop.since, since) && (ROLES.has(w.role) || PLAYERS.includes(w.role)))
    if (isActive(turn, lastSign(turn))) return loopView(loop, turn, clock(now - loop.since), levelsOf(LOOP_CREW, turn, now, extras))
  }
  if (run?.state === 'review' && live.length === 0) return reviewView(run)
  if (live.length === 0) return null
  return goalView('Trying a plan', mine, live, clock(now - Math.min(...mine.map((w) => w.at))), levelsOf(GOAL_CREW, mine, now, extras))
}

/** The levels while nothing runs: everyone resting. */
export const idleLevels = (extras = [], hasPlayers = false) => levelsOf(hasPlayers ? LOOP_CREW : GOAL_CREW, [], 0, extras)

const rowName = (w) => [w.role, w.task].filter(Boolean).join(' ')

function loopView(loop, turn, time, levels) {
  const roles = [['farm-consumer'], ['reporter'], PLANNERS, [...BUILDERS, ...CHECKERS]]
  const live = turn.filter((w) => w.state === 'run')
  const now = roles.findIndex((rs) => live.some((w) => rs.includes(w.role)))
  const all = latest(turn)
  const failed = all.filter((w) => w.state === 'fail')
  return {
    kind: 'loop', state: 'running', title: `Megaloop, turn ${Math.max(1, loop.turns)}`, badge: 'looping', time,
    stages: ['play', 'tickets', 'plan', 'build'].map((name, i) => ({ name, state: i === now ? 'running' : all.some((w) => roles[i].includes(w.role)) ? 'passed' : 'pending' })),
    tone: failed.length ? 'bad' : 'warn', ...count(all), levels,
    rows: failed.slice(-3).map((w) => ({ text: `${rowName(w)} failed`, tone: 'bad' })),
    ask: 'Nothing needed from you yet.', actions: [],
  }
}

function goalView(title, mine, live, time, levels) {
  const all = latest(mine)
  const failed = all.filter((w) => w.state === 'fail')
  const now = live.length ? stageOf(live[live.length - 1]) : all.length ? stageOf(all[all.length - 1]) : 0
  const hasPlan = all.some((w) => stageOf(w) === 0)
  const stages = ['plan', 'build', 'check']
    .map((name, i) => ({ name, state: i < now ? 'passed' : i === now ? 'running' : 'pending' }))
    .filter((s, i) => i > 0 || hasPlan)
  return {
    kind: 'goal', state: 'running', title, badge: 'building', time, stages,
    tone: failed.length ? 'bad' : 'warn', ...count(all), levels,
    rows: failed.slice(-3).map((w) => ({ text: `${rowName(w)} failed`, tone: 'bad' })),
    ask: 'Nothing needed from you yet.', actions: [],
  }
}

function planView(run, plan, time, levels) {
  const steps = Array.isArray(plan.steps) ? plan.steps : []
  const passed = steps.filter((s) => s.state === 'passed').length
  const failed = steps.some((s) => s.state === 'failed')
  return {
    kind: 'plan', state: 'running', title: run.title, badge: 'building', time, stages: [],
    tone: failed ? 'bad' : 'warn', done: passed, total: steps.length, unit: 'step', levels,
    rows: steps.map((s, i) => ({
      text: `${i + 1}. ${s.title} (${s.owner})${s.state === 'failed' ? ' failed its gate' : ''}`,
      tone: s.state === 'passed' ? 'ok' : s.state === 'failed' ? 'bad' : s.state === 'running' ? 'warn' : 'muted',
    })),
    ask: 'Nothing needed from you yet.', actions: [],
  }
}

function reviewView(run) {
  const ok = run.result === 'pass'
  const n = run.pending ?? 0
  const look = Array.isArray(run.look) ? run.look : []
  return {
    kind: run.kind, state: 'review', title: run.title, tone: ok ? 'ok' : 'bad', badge: ok ? 'ready' : 'failed',
    time: run.end ? clock(run.end - run.at) : '', stages: [], done: 0, total: 0, unit: '', levels: [],
    rows: [
      ok ? { text: 'All checks passed.', tone: 'ok' } : { text: `Failed: ${run.why || 'a check did not pass'}`, tone: 'bad' },
      ...look.slice(0, 4).map((text) => ({ text: `Look at: ${text}`, tone: 'ink' })),
      ...(look.length > 4 ? [{ text: `and ${look.length - 4} more`, tone: 'muted' }] : []),
      ...(n ? [{ text: `${plural(n, 'change')} noted`, tone: 'accent' }] : []),
    ],
    ask: n ? 'More changes? Just tell me. Or build these.' : 'Your turn: tell me what to change, or accept it.',
    // What each button says for the user, in plain words the review skill understands.
    actions: n
      ? [{ key: 'farm-go', label: 'Build changes', text: 'Go ahead, build the changes.' }]
      : [{ key: 'farm-accept', label: 'Accept', text: 'I accept the result.' }],
  }
}

const progress = (v) => (!v.total ? '' : v.unit === 'step' ? `${v.done} of ${plural(v.total, 'step')}` : [`${v.total - v.done} working`, `${v.done - v.failed} done`, v.failed ? `${v.failed} failed` : ''].filter(Boolean).join(', '))

/** One seat as text: name, how many, task. */
export const seatText = (s) => [s.name, s.count > 1 ? `x${s.count}` : '', s.task].filter(Boolean).join(' ')
const STATE_WORD = { fail: ' (failed)', stop: ' (stopped)' }

/** Plain lines for /pulse. */
export function farmLines(view, t, width = 80) {
  if (!view) return []
  const mark = { ok: t.icons.passed, bad: t.icons.failed, warn: t.icons.running, muted: t.icons.pending, accent: t.icons.plan, ink: t.icons.view }
  return [
    `${view.title} (${view.badge})`,
    ...[[progress(view), view.time].filter(Boolean).join(' · ')].filter(Boolean),
    ...view.rows.map((r) => clip(`${mark[r.tone] ?? ''} ${r.text}`.trim(), width)),
    ...view.levels.flatMap((l) => [
      l.name,
      ...l.seats.map((s) => clip(`  ${{ run: t.icons.running, done: t.icons.passed, fail: t.icons.failed, stop: t.icons.idle }[s.state]} ${seatText(s)}${STATE_WORD[s.state] ?? ''} ${s.time}`, width)),
      ...(l.resting.length ? [`  resting: ${l.resting.join(', ')}`] : []),
    ]),
    view.ask,
  ].map((l, i) => (i ? `  ${l}` : l))
}

export { progress as farmProgress }
