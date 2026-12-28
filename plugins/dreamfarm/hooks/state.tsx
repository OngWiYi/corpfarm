import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Worker } from '../types'

// Publishes worker state for the shared farm UI engine (hooks/ui/engine.tsx): atom { plugin: 'dreamfarm', key: 'workers' }.
// This plugin draws no pane.
const workers = atom({ plugin: 'dreamfarm', key: 'workers' } as const, [])
const runs = atom({ plugin: 'dreamfarm', key: 'runs' } as const, [])

// A child session knows it is one by the [farm:<task> <role>] marker in its prompt.
const tag = atom({ plugin: 'dreamfarm', key: 'tag' } as const, null)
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
    const role = a.type.replace(/^dreamfarm:/, '')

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
  fresh.push(...kids)
  await update($, workers, cur => [...fresh, ...cur.filter(w => !w.run)])
  if (fresh.some(w => w.state === 'run')) await pull($)
}

// The engine runs this inside its own session.start: a plugin may hook that event once.
export async function start($: EngineInterface, _e: any) {
  await update($, workers, w => w)
  void pull($).catch(() => undefined)
  // Live view: every 1.5 s, but it only works while a run is open.
  $.clock.every(1500, async () => {
    if (isPolling) return
    isPolling = true
    try {
      await poll($)
      await publish($)
    } catch {
      // a failed tick is retried on the next one
    } finally {
      isPolling = false
    }
  })
}

async function track($: EngineInterface, text: string) {
  void pull($).catch(() => undefined)
  const m = /^\s*\[farm:([\w-]+) ([\w-]+)\]/.exec(text)
  if (m) {
    const at = await $.clock.now()
    await update($, tag, () => ({ task: m[1], role: m[2], at, isBusy: true }))
  }
  void publish($, m || (await read($, tag)) ? true : undefined).catch(() => undefined)
}

async function remember($: EngineInterface, run: string | undefined) {
  if (run) await update($, runs, r => (r.includes(run) ? r : [...r, run].slice(-3)))
  void poll($).catch(() => undefined)
}

export const register: Register = on => {
  on('turn.complete', async ($, e, next) => {
    void pull($).catch(() => undefined)
    if (!(e as { agentId?: string }).agentId) void publish($, false).catch(() => undefined)

    return next(e)
  })
  on('prompt.submit', async ($, e, next) => {
    await track($, String(e.text ?? '')).catch(() => undefined) // bookkeeping only: the prompt still goes through
    return next(e)
  }).catch(($, e, next) => next(e))
  // A workflow agent starts: remember its run so the timer can read the journal.
  on('agent.spawn', async ($, e, next) => {
    const out = await next(e)
    await remember($, e.workflow?.runId).catch(() => undefined) // bookkeeping only: the agent already started
    return out
  }).catch(($, e, next) => next(e))
}
