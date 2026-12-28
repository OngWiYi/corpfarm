// corpfarm state contract: every value the plugin keeps in $.state, plus the farm state it reads.

export type RepoChange = {
  /** folder name of the repo root, shown on its button */
  name: string
  /** repo root (nearest `.git` above the file, else the session folder holding it), `/`-separated */
  root: string
  /** the last file recorded in it */
  last: string
  created: string[]
  modified: string[]
  deleted: string[]
}

export type GitScan = {
  /** repo roots whose baseline has been taken */
  roots: string[]
  /** files dirty in git before this session touched them */
  baseline: Record<string, number>
  /** files the scan has already recorded, with the mtime it saw */
  seen: Record<string, number>
}

export type PulseStats = { turns: number; tools: number; startedAt: number }

export type PulseConfig = {
  theme: 'sakura' | 'night' | 'modern' | 'playful' | 'clean' | 'neon'
  layout: 'panel' | 'band' | 'both'
  ide: 'auto' | 'webstorm' | 'intellij' | 'vscode' | 'cursor' | 'claude' | 'notepadpp'
  showChangedRepos: boolean
  pipelineUrl: string
  /** dollars a month the user set; 0 = none */
  monthlyBudget: number
}

/** What the plugin found out about the machine at session start. */
export type PulseHost = {
  platform: 'win32' | 'darwin' | 'linux'
  home: string
  /** installed IDE ids (always includes 'claude') */
  installed: string[]
  /** launcher per installed IDE ('' for claude) */
  exes: Record<string, string>
}

// The farm: what the agents do now, the plan being carried out, and the run on record.
export type Worker = {
  id: string
  role: string
  task: string
  state: 'run' | 'done' | 'fail' | 'stop'
  at: number
  end?: number
  run?: string // workflow run id, when read from its journal
}

export type Tag = { task: string; role: string; at: number; isBusy: boolean }

export type Step = {
  title: string
  owner: string
  state: 'pending' | 'running' | 'passed' | 'failed'
  gate?: { passed: boolean }
}
export type Plan = { title: string; steps: Step[] }

/** .marryhut/run.json, written by scripts/farm.py; gone once the user accepted the result. */
export type Run = {
  note: string
  kind: 'goal' | 'plan'
  title: string
  state: 'running' | 'review'
  at: number
  end?: number
  result?: 'pass' | 'fail'
  why?: string
  look?: string[]
  /** changes noted and not built yet */
  pending?: number
}

/** What this computer's chats spent in a calendar month (`2027-01`), estimated. */
export type MonthSpend = { month: string; total: number }

declare module 'claude-code' {
  interface PluginState {
    corpfarm: {
      round: RepoChange[]
      session: RepoChange[]
      stats: PulseStats
      note: string | null
      month: MonthSpend
      config: PulseConfig
      host: PulseHost | null
      /** extra session directories (from /add-dir) */
      dirs: string[]
      /** the repo shown in the in-Claude repo pane (ide = claude, or a failed launch) */
      repoView: RepoChange | null
      /** git scan of the session's folders: dirty files at start and files already recorded, file -> mtime (-1 = deleted) */
      scan: GitScan
      tag: Tag | null
      workers: Worker[]
      runs: string[]
      plan: Plan | null
      run: Run | null
    }
  }
}
