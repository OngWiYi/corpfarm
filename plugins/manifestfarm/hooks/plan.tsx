import { atom, update } from 'claude-code'
import type { Register } from 'claude-code'

// Publishes the plan for the shared farm UI engine: atom { plugin: 'manifestfarm', key: 'plan' }.
// This plugin draws no pane. cultivate keeps .marryhut/plan-state.json current; this module only mirrors it.
const plan = atom({ plugin: 'manifestfarm', key: 'plan' } as any, null as any)
const FILE = '.marryhut/plan-state.json'
let isPolling = false

async function sync($: any) {
  let next: unknown = null
  try {
    const cwd = (await $.session.info())?.cwd
    const s = JSON.parse(await $.fs.read(cwd ? `${cwd}/${FILE}` : FILE))
    next = {
      title: String(s.title ?? ''),
      steps: (s.steps ?? []).map((x: any) => ({
        title: String(x.title ?? ''),
        owner: String(x.owner ?? ''),
        state: x.state,
        ...(x.gate ? { gate: { passed: !!x.gate.passed } } : {}),
      })),
    }
  } catch {
    // no plan run yet, or a half-written file: the next tick reads it whole
  }
  await update($, plan, () => next as any)
}

// The engine runs this inside its own session.start: a plugin may hook that event once.
export async function start($: any, _e: any) {
  void sync($).catch(() => undefined)
  $.clock.every(1500, async () => {
    if (isPolling) return
    isPolling = true
    try {
      await sync($)
    } catch {
      // a failed tick is retried on the next one
    } finally {
      isPolling = false
    }
  })
}

export const register: Register = on => {
}
