// Farm panel model: what dreamfarm and manifestfarm published, as rows in the pulse's theme. Pure.
// A plugin that never published is not shown (its atom still holds the FARM_UNSET sentinel).
//   dreamfarm    workers: [{ id, role, task, state: run|done|fail|stop, at, end?, run? }]
//   manifestfarm plan:    { title, steps: [{ title, owner, state: pending|running|passed|failed, gate?: { passed } }] } | null

export const FARM_UNSET = 'unset'

const STEP_STATES = ['pending', 'running', 'passed', 'failed']
const WORKER_STATE = { run: 'running', done: 'passed', fail: 'failed', stop: 'pending' }

const clip = (s, n) => (s.length > n ? s.slice(0, Math.max(0, n - 1)) + '…' : s)
const join = (...parts) => parts.filter((p) => p !== '' && p !== undefined && p !== null).join(' ')
const tone = (state) => (state === 'passed' ? 'ok' : state === 'failed' ? 'bad' : state === 'running' ? 'warn' : 'muted')

/** The latest worker per role, in first-seen order. */
export function latestByRole(workers) {
  const byRole = new Map()
  for (const w of Array.isArray(workers) ? workers : []) byRole.set(w.role, w)
  return [...byRole.values()]
}

/** Plan steps with a known state. */
const stepState = (s) => (STEP_STATES.includes(s?.state) ? s.state : 'pending')

/**
 * Sections for the side pane: [{ id, title, rows: [{ text, tone }] }]. `tone` is one of
 * accent | ok | warn | bad | muted (a key of the theme). Plugins that never published are left out.
 */
export function farmSections(workers, plan, t, width = 44) {
  const I = t.icons
  const out = []
  if (workers !== FARM_UNSET && workers !== undefined) {
    const rows = latestByRole(workers).map((w) => {
      const st = WORKER_STATE[w.state] ?? 'pending'
      return { text: clip(join(I[st], w.role, w.task ?? ''), width), tone: tone(st) }
    })
    out.push({ id: 'dreamfarm', title: 'dreamfarm', rows: rows.length ? rows : [{ text: join(I.idle, 'idle'), tone: 'muted' }] })
  }
  if (plan !== FARM_UNSET && plan !== undefined) {
    const rows = []
    if (plan === null) rows.push({ text: join(I.idle, 'no plan yet'), tone: 'muted' })
    else {
      rows.push({ text: clip(join(I.plan, plan.title ?? ''), width), tone: 'accent' })
      for (const s of Array.isArray(plan.steps) ? plan.steps : []) {
        const st = stepState(s)
        rows.push({ text: clip(join(I[st], s.title ?? ''), width), tone: tone(st) })
        const gate = s.gate == null ? '' : join(I.gate, s.gate.passed ? 'pass' : 'fail')
        rows.push({
          text: clip(`  ${I.owner}${s.owner || '?'}${gate === '' ? '' : ` ${gate}`}`, width),
          tone: s.gate ? (s.gate.passed ? 'ok' : 'bad') : 'muted',
        })
      }
    }
    out.push({ id: 'manifestfarm', title: 'manifestfarm', rows })
  }
  return out
}

/** One short text per published plugin, for the band: [{ id, text, tone }]. */
export function farmBand(workers, plan, t) {
  const I = t.icons
  const out = []
  if (workers !== FARM_UNSET && workers !== undefined) {
    const list = latestByRole(workers)
    const n = (st) => list.filter((w) => WORKER_STATE[w.state] === st).length
    const run = n('running')
    const fail = n('failed')
    const counts = [`${run} running`, `${n('passed')} done`, ...(fail > 0 ? [`${fail} failed`] : [])].join(' · ')
    const text = list.length === 0 ? join(I.idle, 'dreamfarm idle') : join(I.running, 'dreamfarm', counts)
    out.push({ id: 'dreamfarm', text, tone: fail > 0 ? 'bad' : run > 0 ? 'warn' : 'muted' })
  }
  if (plan !== FARM_UNSET && plan !== undefined) {
    if (plan === null) out.push({ id: 'manifestfarm', text: join(I.idle, 'manifestfarm no plan'), tone: 'muted' })
    else {
      const steps = Array.isArray(plan.steps) ? plan.steps : []
      const done = steps.filter((s) => stepState(s) === 'passed').length
      const failed = steps.some((s) => stepState(s) === 'failed')
      const running = steps.some((s) => stepState(s) === 'running')
      const text = join(I.plan, `manifestfarm ${done}/${steps.length} steps`, failed ? `${I.failed}` : running ? `${I.running}` : '')
      out.push({ id: 'manifestfarm', text, tone: failed ? 'bad' : running ? 'warn' : done === steps.length && steps.length > 0 ? 'ok' : 'muted' })
    }
  }
  return out
}

/** Plain text lines for /pulse: a heading per published plugin and its rows. */
export function farmLines(workers, plan, t, width = 80) {
  const out = []
  for (const s of farmSections(workers, plan, t, width)) out.push(s.title, ...s.rows.map((r) => `  ${r.text}`))
  return out
}
