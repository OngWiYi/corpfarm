import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Plan, Run, Worker } from '../types'

// What the farm is doing: its agents, the plan being carried out and the run on record. register.tsx draws it.
const workers = atom({ plugin: 'corpfarm', key: 'workers' } as const, [])
const runs = atom({ plugin: 'corpfarm', key: 'runs' } as const, [])

// A child session knows it is one by the [farm:<task> <role>] marker in its prompt.
const tag = atom({ plugin: 'corpfarm', key: 'tag' } as const, null)
const plan = atom({ plugin: 'corpfarm', key: 'plan' } as const, null)
const run = atom({ plugin: 'corpfarm', key: 'run' } as const, null)
let isPolling = false

/** A file of the hut as JSON; null when absent or half written (the next tick reads it whole). */
async function hut($: EngineInterface, name: string): Promise<any> {
  try {
    return JSON.parse(String(await $.fs.read(`${await $.session.cwd()}/.marryhut/${name}`)))
  } catch {
    return null
  }
}

// Mirrors the two files the scripts keep. Writes only on a change, so an idle panel is not redrawn.
async function mirror($: EngineInterface) {
  const r = (await hut($, 'run.json')) as Run | null
  const p = r?.kind === 'plan' ? ((await hut($, 'plan-state.json')) as Plan | null) : null
  if (JSON.stringify(r) !== JSON.stringify(await read($, run))) await update($, run, () => r)
  if (JSON.stringify(p) !== JSON.stringify(await read($, plan))) await update($, plan, () => p)
}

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

// Free engine calls only: no model, no token counting.
async function pull($: EngineInterface) {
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

/** An agent that ended but reported a failed gate or a failed task. */
const isBad = (r: any) => (typeof r?.exit === 'number' && r.exit !== 0) || r?.status === 'failed' || r?.status === 'blocked'

// An agent writes its transcript as it works. One this quiet was killed: a single command may run 10 minutes at most.
const SILENT_MS = 11 * 60000

/** When an agent really started and last did something, from its own files. */
async function times($: EngineInterface, dir: string, id: string): Promise<{ from?: number; to?: number }> {
  const at = (f: string) => $.fs.stat(`${dir}/${f}`).then(s => s.mtimeMs, () => undefined)
  return { from: await at(`agent-${id}.meta.json`), to: await at(`agent-${id}.jsonl`) }
}

// Reads each tracked workflow run's journal: 'started' lines make workers, 'result' lines finish them.
async function poll($: EngineInterface) {
  const rs = await read($, runs)
  const kids = await children($)
  // Plain helpers (players, critics) end between turns too: look again while one is at work.
  if ((await read($, workers)).some(w => !w.run && w.state === 'run')) await pull($)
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
        else if (d.type === 'result') ended.set(d.agentId, isBad(d.result) ? 'fail' : 'done')
        else if (d.type === 'error' || d.type === 'failed') ended.set(d.agentId, 'fail')
      } catch {
        // a half-written line: the next tick reads it whole
      }
    }
    for (const s of started) {
      const id = `${run}:${s.agentId}`
      const prev = byId.get(id)
      if (prev && prev.state !== 'run' && prev.state !== 'stop') {
        fresh.push(prev) // finished: nothing about it changes any more
        continue
      }
      const { from, to } = await times($, `${base}/subagents/workflows/${run}`, s.agentId)
      const state = ended.get(s.agentId) ?? (to !== undefined && now - to > SILENT_MS ? 'stop' : 'run')
      const [role = 'agent', ...rest] = s.label.split(' ')
      fresh.push({ id, role, task: rest.join(' '), state, at: from ?? prev?.at ?? now, end: state === 'run' ? undefined : (to ?? now), run })
    }
  }
  fresh.push(...kids)
  await update($, workers, cur => [...fresh, ...cur.filter(w => !w.run)])
  if (fresh.some(w => w.state === 'run')) await pull($)
}

// register.tsx runs this inside its session.start.
export async function start($: EngineInterface) {
  await mirror($).catch(() => undefined)
  void pull($).catch(() => undefined)
  // Every 1.5 s: two small file reads, and the journals only while a run is open.
  $.clock.every(1500, async () => {
    if (isPolling) return
    isPolling = true
    try {
      await mirror($)
      await poll($)
      await publish($)
    } catch {
      // a failed tick is retried on the next one
    } finally {
      isPolling = false
    }
  })
}

/** A prompt went in: a child session marks itself busy. */
export async function track($: EngineInterface, text: string) {
  void pull($).catch(() => undefined)
  const m = /^\s*\[farm:([\w-]+) ([\w-]+)\]/.exec(text)
  if (m) {
    const at = await $.clock.now()
    await update($, tag, () => ({ task: m[1], role: m[2], at, isBusy: true }))
  }
  void publish($, m || (await read($, tag)) ? true : undefined).catch(() => undefined)
}

/** A workflow agent started: remember its run so the timer can read the journal. */
export async function remember($: EngineInterface, run: string | undefined) {
  if (run) await update($, runs, r => (r.includes(run) ? r : [...r, run].slice(-3)))
  void poll($).catch(() => undefined)
}

/** The main turn ended: a child session reports itself idle. */
export function settle($: EngineInterface, isMain: boolean) {
  void pull($).catch(() => undefined)
  if (isMain) void publish($, false).catch(() => undefined)
}
