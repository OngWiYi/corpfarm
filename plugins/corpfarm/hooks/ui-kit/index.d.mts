// Types for the corpfarm ui-kit.

export type ThemeName = 'sakura' | 'night' | 'modern' | 'playful' | 'clean' | 'neon'
export type Layout = 'panel' | 'band' | 'both'
export type IdeId = 'webstorm' | 'intellij' | 'vscode' | 'cursor' | 'claude' | 'notepadpp'
export type Config = {
  theme: ThemeName
  layout: Layout
  ide: IdeId | 'auto'
  showChangedRepos: boolean
  pipelineUrl: string
  monthlyBudget: number
}
export type ConfigKey = keyof Config

export const DEFAULTS: Readonly<Config>
/** defaults ← each layer; every key is validated, bad values and unknown keys are dropped. */
export function mergeConfig(...layers: Array<Partial<Config> | Record<string, unknown> | null | undefined>): Config

// additive
export const CONFIG_KEYS: readonly ConfigKey[]
export const THEMES: readonly ThemeName[]
export const LAYOUTS: readonly Layout[]
export const IDE_IDS: readonly IdeId[]
export const IDE_CHOICES: readonly (IdeId | 'auto')[]
/** The normalised value (trimmed, lower-cased enums; 'true'/'on'/'yes'/'1' booleans), or undefined if invalid. */
export function validateValue<K extends ConfigKey>(key: K, value: unknown): Config[K] | undefined
export function validateValue(key: string, value: unknown): unknown
// the monthly budget
export type Ledger = { month: string; total: number; seen: Array<{ id: string; usd: number }> }
export function monthOf(ms: number): string
export function openLedger(raw: unknown, month: string): Ledger
export function addSpend(raw: unknown, chat: { id: string; usd: number; startedAt: number; now: number }): Ledger
export function setSpent(raw: unknown, usd: number, now: number): Ledger
export function budgetRow(budget: number, total: number): { left: number; note: string } | null

export type IconName =
  | 'repo' | 'new' | 'edit' | 'del' | 'pipeline' | 'cost' | 'usage' | 'context' | 'turns' | 'tools' | 'time'
  | 'done' | 'todo' | 'progress' | 'stalled' | 'blocked' | 'session' | 'view' | 'open' | 'note'
  | 'pending' | 'running' | 'passed' | 'failed' | 'gate' | 'idle' | 'plan' | 'owner'
/** additive: theme-flavoured wording for common phrases */
export type WordName = 'nothingChanged' | 'left' | 'allDone' | 'stalled' | 'openFailed' | 'opened'

export type Design = Record<'bg' | 'surface' | 'tint' | 'ink' | 'inkMuted' | 'pink' | 'purple' | 'onBright' | 'onPurple' | 'neonPink' | 'cyan' | 'cabbage' | 'potato' | 'danger' | 'sun', string>
export type Look = { art: boolean; frame: 'round' | 'bold' | 'double' | null; head: keyof Design; mascot: boolean; checker: boolean; pixel: boolean; meter: 'pixel' | 'pill' | 'blocks' | 'line'; bars: Array<keyof Design>; fuel: string; files: string; rest: string }
export type Theme = {
  name: ThemeName
  accent: string; muted: string; ok: string; warn: string; bad: string; info: string
  border: 'round' | 'single' | 'double' | 'bold' | null
  design: Design
  look: Look
  icons: Record<IconName, string>
  label(s: string): string
  /** 10-cell meter in the theme's glyphs (clean wraps it in [ ]) */
  bar(pctLeft: number): string
  // additive
  words: Record<WordName, string>
  /** ok above 50 % left, warn above 20 %, else bad */
  tone(pctLeft: number): string
}
/** Unknown names fall back to 'sakura'. */
export function theme(name: ThemeName | string): Theme

export const showsPanel: (l: Layout) => boolean
export const showsBand: (l: Layout) => boolean

export type IdeEnv = {
  home: string
  platform: string
  localAppData?: string
  programFiles?: string
  /** additive */
  programFilesX86?: string
  /** additive: the PATH value; on darwin/linux each absolute entry is searched for CLI launchers */
  path?: string
}
/** additive: lists the entry names of a directory; used to expand `*` in candidate paths */
export type ListDir = (dir: string) => Promise<string[]>
export type IdeSpec = {
  id: IdeId
  label: string
  /** absolute paths (forward slashes); a segment may contain `*`, expanded only when `list` is given */
  candidates(env: IdeEnv): string[]
  /** additive: platforms the IDE exists on; undefined = all (Notepad++ is ['win32']) */
  platforms?: readonly string[]
}
export const IDES: readonly IdeSpec[]
/** Always includes 'claude'. `list` is additive: without it, versioned (`*`) paths are skipped. */
export function detectInstalled(exists: (p: string) => Promise<boolean>, env: IdeEnv, list?: ListDir): Promise<IdeId[]>
/**
 * auto = first of webstorm, intellij, cursor, vscode, notepadpp, else claude. A choice that is not installed falls back to auto.
 * `platform` is additive: with it, IDEs unsupported there (Notepad++ off win32) are ignored.
 */
export function resolveIde(choice: IdeId | 'auto', installed: readonly IdeId[], platform?: string): IdeId
/**
 * argv for $.process.run; null for 'claude' or an empty exe.
 * win32: powershell Start-Process. darwin: `open -na <App>.app --args <target>` (JetBrains),
 * `open -a <App>.app <target>` (VS Code, Cursor), `[exe, target]` for CLI launchers.
 * linux: detached `sh -c 'nohup "$0" "$1" &' exe target`. Never PowerShell outside win32.
 */
export function openCommand(ide: IdeId, exe: string, target: string, platform: string): string[] | null

// additive
/** The first existing launcher per installed IDE; `claude` maps to ''. */
export function locateInstalled(
  exists: (p: string) => Promise<boolean>,
  env: IdeEnv,
  list?: ListDir,
): Promise<Partial<Record<IdeId, string>>>
/** Detection env from an environment-like object (case-insensitive keys) with platform defaults. */
export function ideEnv(vars: Record<string, string | undefined> | null | undefined, platform: string, home?: string): IdeEnv
/** Normalises slashes and fills Windows defaults (LOCALAPPDATA, Program Files, Program Files (x86)). */
export function withDefaults(env: IdeEnv): IdeEnv
/** Expands `*` segments via `list`, newest version first. */
export function expand(pattern: string, list: ListDir | undefined, platform: string): Promise<string[]>
/** "⌘" on darwin, "Ctrl" elsewhere. */
export function modKey(platform: string): '⌘' | 'Ctrl'
/** Whether the IDE can exist on the platform (false for unknown ids). */
export function supportedOn(id: IdeId | string, platform: string): boolean

export type FarmTone = 'accent' | 'ok' | 'warn' | 'bad' | 'muted' | 'ink'
export type FarmRow = { text: string; tone: FarmTone }
export type FarmStage = { name: string; state: 'pending' | 'running' | 'passed' }
export type FarmAction = { key: string; label: string; text: string }
export type FarmSeat = { name: string; task: string; state: 'run' | 'done' | 'fail' | 'stop'; count: number; time: string }
export type FarmLevel = { name: string; seats: FarmSeat[]; resting: string[] }
export function seatText(s: FarmSeat): string
export function idleLevels(extras?: string[], hasPlayers?: boolean): FarmLevel[]
export type FarmView = {
  levels: FarmLevel[]
  kind: 'goal' | 'plan' | 'loop'; state: 'running' | 'review'; title: string; tone: FarmTone; badge: string; time: string
  stages: FarmStage[]; done: number; failed?: number; total: number; unit: string; rows: FarmRow[]; ask: string; actions: FarmAction[]
}
export function activeFarm(input: { run?: unknown; workers?: unknown; plan?: unknown; loop?: unknown; extras?: string[]; now?: number }): FarmView | null
export function farmLines(view: FarmView | null, t: Theme, width?: number): string[]
export function farmProgress(view: FarmView): string
export function farmWorkers<T>(workers: T[]): T[]
export function latest<T>(workers: T[]): T[]

export type PixelName = 'heart' | 'sparkle' | 'bread' | 'timer' | 'code' | 'check'
export const ICON_NAMES: readonly PixelName[]
export function iconSvg(name: PixelName, ink: string): string
export function mascotSvg(): string
export function meterSvg(pct: number, colors: { ink: string; on: string; off: string }): string
export function lineSvg(name: string, color: string): string
export function checkerSvg(top: string, bottom: string): string
