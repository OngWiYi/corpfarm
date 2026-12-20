export type Worker = {
  id: string
  role: string
  task: string
  state: 'run' | 'done' | 'fail' | 'stop'
  at: number
  end?: number
  run?: string // workflow run id, when read from its journal
}
export type Ctx = { percent: number; tokens: number; window: number }

declare module 'claude-code' {
  interface PluginState {
    corpfarm: { ctx: Ctx | null; workers: Worker[]; runs: string[]; tick: number }
  }
}
