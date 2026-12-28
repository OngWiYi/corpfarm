export type Step = {
  title: string
  owner: string
  state: 'pending' | 'running' | 'passed' | 'failed'
  gate?: { passed: boolean }
}
export type Plan = { title: string; steps: Step[] }

declare module 'claude-code' {
  interface PluginState {
    manifestfarm: { plan: Plan | null }
  }
}
