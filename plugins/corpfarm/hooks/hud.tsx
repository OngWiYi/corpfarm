import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Ctx, Worker } from '../types'

const PANE = 'corpfarm-hud'
const ctx = atom({ plugin: 'corpfarm', key: 'ctx' } as const, null)
const workers = atom({ plugin: 'corpfarm', key: 'workers' } as const, [])
const runs = atom({ plugin: 'corpfarm', key: 'runs' } as const, [])
const tick = atom({ plugin: 'corpfarm', key: 'tick' } as const, 0)

// Role -> level and face. Unknown agents work the floor (level 3).
const ROLE: Record<string, { lv: number; face: string }> = {
  'toxic-queen': { lv: 0, face: '👸' }, megalord: { lv: 1, face: '🕴️' }, marry: { lv: 1, face: '📚' },
  micromanager: { lv: 2, face: '📋' }, backstabber: { lv: 2, face: '🗡️' },
  dev: { lv: 3, face: '🧑‍💻' }, qa: { lv: 3, face: '🧪' }, ui: { lv: 3, face: '🎀' }, security: { lv: 3, face: '🛡️' }, gate: { lv: 3, face: '🚪' },
}
const info = (r: string) => ROLE[r] ?? { lv: 3, face: '🐣' }
const TITLE = ['👸 Intake · the brief', '🕴️ C-suite · the result', '📋 Middle management · the control', '🧑‍💻 The floor · the work']
const WORK = ['📝', '📊', '📈'] // a running worker climbs one step per tick: draft, chart, growth
type Status = Worker['state'] | 'idle'
const COLOR: Record<Status, string> = { run: 'yellow', done: 'green', fail: 'red', stop: 'gray', idle: 'gray' }
const icon = (s: Status, t: number) => (s === 'run' ? WORK[t % 3] : s === 'done' ? '✅' : s === 'fail' ? '💥' : s === 'stop' ? '💤' : '😴')
const desk = (s: Status, t: number) => (s === 'run' ? WORK[t % 3] : s === 'done' ? '💰' : s === 'fail' ? '📉' : '⬜')
const SAY_IDLE = ['circling back… 🔄', 'waiting for a goal ☕', 'this meeting could be an email 📧']
const SAY_RUN = ['synergising… 📈', 'aligning stakeholders 🤝', 'moving the needle 🎯']
// Every role keeps a fixed desk. Only its status changes.
const ROSTER = ['toxic-queen', 'megalord', 'marry', 'micromanager', 'backstabber', 'dev', 'qa', 'ui', 'security', 'gate']

// One row's status from all the workers that held that role: running wins, else the latest.
function seat(role: string, list: Worker[]): { state: Status; n: number; w?: Worker } {
  const ws = list.filter(w => w.role === role)
  if (ws.length === 0) return { state: 'idle', n: 0 }
  const up = ws.filter(w => w.state === 'run')
  const w = up.length ? up[up.length - 1] : ws[ws.length - 1]

  return { state: w.state, n: up.length || ws.length, w }
}

// 💰 = context budget still free, · = spent.
const budget = (used: number) => '💰'.repeat(10 - Math.round(used / 10)) + '·'.repeat(Math.round(used / 10))
const mood = (left: number) => (left >= 40 ? '😊' : left >= 15 ? '😅' : left >= 5 ? '😰' : '😵')
const hue = (used: number) => (used < 60 ? 'green' : used < 85 ? 'yellow' : 'red')
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
const secs = (w: Worker, now: number) => `${Math.max(0, Math.round(((w.end ?? now) - w.at) / 1000))}s`

// A child session knows it is one by the [farm:<task> <role>] marker in its prompt.
const tag = atom({ plugin: 'corpfarm', key: 'tag' } as const, null)
let isPolling = false

// Child session: writes its own row and workers to the store every session shares.
async function publish($: EngineInterface, isBusy?: boolean) {
  const g = await read($, tag)
  if (!g) return
  if (isBusy !== undefined) await update($, tag, () => ({ ...g, isBusy }))
  const now = await $.clock.now()
  const id = `child:${await $.session.id()}`
  const inner = (await read($, workers)).filter(w => !w.id.startsWith('child:'))
  const state: Worker['state'] = (isBusy ?? g.isBusy) || inner.some(w => w.state === 'run') ? 'run' : 'done'
  const me: Worker = { id, role: g.role, task: g.task, state, at: g.at, end: state === 'run' ? undefined : now, run: 'child' }
  const rows = [me, ...inner.map(w => ({ ...w, id: `${id}:${w.id}`, run: 'child' }))]
  await $.store.set(id, { root: await $.session.root(), seen: now, rows })
}

// Parent session: the rows its children published. A silent child is stopped after 1 minute, forgotten after 30.
async function children($: EngineInterface): Promise<Worker[]> {
  const root = await $.session.root()
  const mine = `child:${await $.session.id()}`
  const now = await $.clock.now()
  const out: Worker[] = []
  for (const key of await $.store.keys()) {
    if (!key.startsWith('child:') || key === mine) continue
    const v = (await $.store.get(key)) as { root: string; seen: number; rows: Worker[] } | undefined
    if (!v) continue
    if (now - v.seen > 30 * 60000) await $.store.delete(key)
    else if (v.root === root) out.push(...v.rows.map(w => (w.state === 'run' && now - v.seen > 60000 ? { ...w, state: 'stop' as const, end: v.seen } : w)))
  }

  return out
}

// Opens the panel beside the transcript and says what happened. A refused open must never break a hook.
async function openPane($: EngineInterface): Promise<string> {
  try {
    const r = await $.ui.open({ id: PANE, title: 'Corpfarm', columns: 46 })

    return r.isPlaced ? 'shown' : 'opened but no surface draws it here (the window may be too narrow to dock it)'
  } catch (err) {
    return `failed: ${String((err as Error).message ?? err).slice(0, 120)}`
  }
}

// Free engine calls only: no model, no token counting.
async function pull($: EngineInterface) {
  const { context } = await $.session.usage()
  const c: Ctx = { percent: Math.round(context.percent ?? 0), tokens: context.tokens ?? 0, window: context.window }
  await update($, ctx, () => c)
  // Ordinary subagents come from the engine's list. Workflow agents are not in it: poll() reads their journal.
  const now = await $.clock.now()
  const seen = await $.agent.list()
  const old = await read($, workers)
  const byId = new Map(old.map(w => [w.id, w]))
  const plain = seen.map(a => {
    const prev = byId.get(a.id)
    const state: Worker['state'] = a.status === 'completed' ? 'done' : a.status === 'failed' ? 'fail' : a.status === 'killed' ? 'stop' : 'run'
    const role = a.type.replace(/^corpfarm:/, '')

    return { id: a.id, role, task: a.description, state, at: prev?.at ?? now, end: state === 'run' ? undefined : (prev?.end ?? now) }
  })
  await update($, workers, cur => [...cur.filter(w => w.run), ...plain])
}

// Reads each tracked workflow run's journal: 'started' lines make workers, 'result' lines finish them.
async function poll($: EngineInterface) {
  const rs = await read($, runs)
  const kids = await children($)
  if (rs.length === 0 && kids.length === 0) return
  const { transcriptPath } = await $.session.info()
  const base = transcriptPath.replace(/\.jsonl$/, '')
  const now = await $.clock.now()
  const old = await read($, workers)
  const byId = new Map(old.map(w => [w.id, w]))
  const fresh: Worker[] = []
  for (const run of rs) {
    let text = ''
    try {
      text = await $.fs.read(`${base}/subagents/workflows/${run}/journal.jsonl`)
    } catch {
      continue
    }
    const started: { agentId: string; label: string }[] = []
    const ended = new Map<string, Worker['state']>()
    for (const line of text.split('\n')) {
      try {
        const d = JSON.parse(line)
        if (d.type === 'started') started.push({ agentId: d.agentId, label: String(d.label ?? 'agent') })
        else if (d.type === 'result') ended.set(d.agentId, 'done')
        else if (d.type === 'error' || d.type === 'failed') ended.set(d.agentId, 'fail')
      } catch {
        // a half-written line: the next tick reads it whole
      }
    }
    for (const s of started) {
      const id = `${run}:${s.agentId}`
      const prev = byId.get(id)
      const state = ended.get(s.agentId) ?? 'run'
      const [role, ...rest] = s.label.split(' ')
      fresh.push({ id, role, task: rest.join(' '), state, at: prev?.at ?? now, end: state === 'run' ? undefined : (prev?.end ?? now), run })
    }
  }
  if (kids.some(w => w.state === 'run') && !old.some(w => w.run === 'child')) await openPane($)
  fresh.push(...kids)
  await update($, workers, cur => [...fresh, ...cur.filter(w => !w.run)])
  if (fresh.some(w => w.state === 'run')) {
    await update($, tick, t => t + 1)
    await pull($)
  }
}

// Draws the panel: context left, then one fixed row per role.
async function render($: EngineInterface, e: any) {
  const { Box, Text, Button } = $.ui.resolve(e)
  const c = await read($, ctx)
  const list = await read($, workers)
  const now = await $.clock.now()
  const t = await read($, tick)
  const seats = ROSTER.map(r => ({ r, ...seat(r, list) }))
  const running = seats.filter(x => x.state === 'run').length
  const done = seats.filter(x => x.state === 'done').length
  const say = running ? SAY_RUN[t % 3] : done && !seats.some(x => x.state === 'fail') ? 'quarter closed! 🎉' : SAY_IDLE[Math.floor(t / 4) % 3]

  return (
    <Box flexDirection="column" borderStyle="round" borderColor={running ? 'yellow' : 'cyan'} paddingX={2} paddingY={1}>
      <Text bold color="cyan">
        💼   C O R P F A R M   💼
      </Text>
      <Text> </Text>
      {c ? (
        <Text color={hue(c.percent)}>
          🧑‍💼  {mood(100 - c.percent)}   {budget(c.percent)}   <Text bold>{100 - c.percent}%</Text> budget left
        </Text>
      ) : (
        <Text dimColor>counting the budget…</Text>
      )}
      {c && (
        <Text dimColor>
          {'       '}
          {Math.round(c.tokens / 1000)}k of {Math.round(c.window / 1000)}k tokens spent
        </Text>
      )}
      <Text> </Text>
      <Text bold>🏢  The office</Text>
      <Text>
        {'   '}
        {seats.map(x => desk(x.state, t)).join(' ')}
      </Text>
      <Text>
        {'   '}
        <Text bold>{running}</Text> working   ·   <Text bold>{done}</Text> delivered   ·   {seats.length - running - done} idle
      </Text>
      <Text italic dimColor>
        {'   '}
        {say}
      </Text>
      {[0, 1, 2, 3].map(lv => (
        <Box key={`l${lv}`} flexDirection="column">
          <Text> </Text>
          <Text bold>{TITLE[lv]}</Text>
          {seats
            .filter(x => info(x.r).lv === lv)
            .map(x => (
              <Text key={x.r} color={COLOR[x.state]} dimColor={x.state === 'idle'}>
                {'   '}
                {info(x.r).face}  {x.r.padEnd(12)} {icon(x.state, t)}  {x.w ? secs(x.w, now).padStart(4) : '    '}   {x.n > 1 ? `×${x.n}  ` : ''}
                <Text dimColor>{x.w ? clip(x.w.task, 28) : 'idle'}</Text>
              </Text>
            ))}
        </Box>
      ))}
      <Text> </Text>
      <Box>
        <Button key="r" label="🔄 Refresh" onPress={() => pull($)} />
        <Text>{'   '}</Text>
        <Button key="c" label="🧹 Clear desks" onPress={() => update($, workers, l => l.filter(w => w.state === 'run'))} />
      </Box>
    </Box>
  )
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'hud', description: 'Farm panel: context left and worker status' })
    void pull($)
    // Live view: every 1.5 s, but it only works while a run is open.
    $.clock.every(1500, async () => {
      if (isPolling) return
      isPolling = true
      try {
        await poll($)
        await publish($)
      } finally {
        isPolling = false
      }
    })

    return next(e)
  })
  on('command.run', { command: 'hud' }, async $ => {
    await pull($)
    await poll($)
    const how = await openPane($)

    return { text: `Farm panel: ${how}.` }
  })
  on('turn.complete', async ($, e, next) => {
    void pull($)
    if (!(e as { agentId?: string }).agentId) void publish($, false)

    return next(e)
  })
  on('prompt.submit', async ($, e, next) => {
    void pull($)
    const m = /^\s*\[farm:([\w-]+) ([\w-]+)\]/.exec(String(e.text ?? ''))
    if (m) {
      const at = await $.clock.now()
      await update($, tag, () => ({ task: m[1], role: m[2], at, isBusy: true }))
    }
    void publish($, m || (await read($, tag)) ? true : undefined)

    return next(e)
  })
  // A workflow agent starts: remember its run so the timer can read the journal, and open the panel once per run.
  on('agent.spawn', async ($, e, next) => {
    const out = await next(e)
    const run = e.workflow?.runId
    if (run) {
      const isNew = !(await read($, runs)).includes(run)
      await update($, runs, r => (r.includes(run) ? r : [...r, run].slice(-3)))
      if (isNew) await openPane($)
    }
    void poll($)

    return out
  })
  on('ui.render', { component: 'Pane', requestId: PANE }, ($, e) => render($, e))
}
