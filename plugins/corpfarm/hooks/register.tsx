// The session panel: cost, limits and context left, the repos Claude changed, and the farm at work.
// Config, themes, IDE launch and the farm view come from ./ui-kit; ./state watches the agents.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, PluginOptions, Register } from 'claude-code'

import type { PulseConfig, PulseHost, RepoChange } from '../types'
import {
  CONFIG_FILE_REL,
  DEFAULTS,
  IDES,
  LAYOUTS,
  THEMES,
  activeFarm,
  addSpend,
  applySetting,
  budgetRow,
  farmLines,
  farmProgress,
  seatText,
  ideEnv,
  locateInstalled,
  mergeConfig,
  monthOf,
  openCommand,
  resolveIde,
  setSpent,
  showsBand,
  showsPanel,
  supportedOn,
  theme,
  validateValue,
} from './ui-kit/index.mjs'
import type { FarmView, IdeId, Ledger, Theme } from './ui-kit/index.mjs'
import { cabbagePane, cabbageRow } from './cabbage'
import { remember, settle, start, track } from './state'

const PANE = 'corpfarm'
const SETTINGS_PANE = 'corpfarm-config'
const REPO_PANE = 'corpfarm-repo'

const round = atom({ plugin: 'corpfarm', key: 'round' } as const, [])
const session = atom({ plugin: 'corpfarm', key: 'session' } as const, [])
const statsAtom = atom({ plugin: 'corpfarm', key: 'stats' } as const, { turns: 0, tools: 0, startedAt: 0 })
const note = atom({ plugin: 'corpfarm', key: 'note' } as const, null)
const monthAtom = atom({ plugin: 'corpfarm', key: 'month' } as const, { month: '', total: 0 })
const configAtom = atom({ plugin: 'corpfarm', key: 'config' } as const, { ...DEFAULTS })
const hostAtom = atom({ plugin: 'corpfarm', key: 'host' } as const, null)
const dirsAtom = atom({ plugin: 'corpfarm', key: 'dirs' } as const, [])
const repoView = atom({ plugin: 'corpfarm', key: 'repoView' } as const, null)
// ./state writes these three; the engine's scan wants a literal atom in each file that reads one.
const farmWorkers = atom({ plugin: 'corpfarm', key: 'workers' } as const, [])
const farmPlan = atom({ plugin: 'corpfarm', key: 'plan' } as const, null)
const farmRun = atom({ plugin: 'corpfarm', key: 'run' } as const, null)
const scanAtom = atom({ plugin: 'corpfarm', key: 'scan' } as const, { roots: [], baseline: {}, seen: {} })

// the plugin's userConfig values; register() runs again (with new options) when they change
let userOptions: PluginOptions = {}

type Platform = PulseHost['platform']
type Kind = 'created' | 'modified' | 'deleted'
type DrawEvent = Parameters<EngineInterface['ui']['resolve']>[0]

// ---------------------------------------------------------------- paths

const slash = (p: string) => p.split(String.fromCharCode(92)).join('/')
const isAbsolute = (p: string) => /^([A-Za-z]:)?\//.test(p)
const dirname = (p: string) => {
  const i = p.lastIndexOf('/')
  return i <= 0 ? (i === 0 ? '/' : '') : /^[A-Za-z]:$/.test(p.slice(0, i)) ? `${p.slice(0, i)}/` : p.slice(0, i)
}
const basename = (p: string) => p.replace(/\/+$/, '').slice(p.replace(/\/+$/, '').lastIndexOf('/') + 1)

/** `/`-separated, `.` and `..` resolved, no trailing slash (but a bare root keeps it). */
export function cleanPath(p: string): string {
  const s = slash(p)
  const m = /^([A-Za-z]:)?(\/?)/.exec(s)
  const prefix = `${m?.[1] ?? ''}${m?.[2] ?? ''}`
  const out: string[] = []
  for (const seg of s.slice(prefix.length).split('/')) {
    if (seg === '' || seg === '.') continue
    if (seg === '..') out.pop()
    else out.push(seg)
  }
  return prefix + out.join('/')
}

/** Windows and macOS (APFS default) are case-insensitive; Linux is not. */
const fold = (p: string, platform: Platform) => (platform === 'linux' ? p : p.toLowerCase())

export function isInside(file: string, dir: string, platform: Platform): boolean {
  const f = fold(cleanPath(file), platform)
  const d = fold(cleanPath(dir), platform).replace(/\/$/, '')
  return f === d || f.startsWith(`${d}/`)
}

// ---------------------------------------------------------------- host + config

async function detectPlatform($: EngineInterface): Promise<Platform> {
  const os = await $.env.get('OS').catch(() => undefined)
  if (os === 'Windows_NT') return 'win32'
  const cwd = await $.session.cwd().catch(() => '')
  if (/^[A-Za-z]:/.test(cwd) || cwd.includes(String.fromCharCode(92))) return 'win32'
  const isMac = await $.fs.exists('/System/Library/CoreServices/SystemVersion.plist').catch(() => false)
  return isMac ? 'darwin' : 'linux'
}

async function detectHost($: EngineInterface): Promise<PulseHost> {
  const platform = await detectPlatform($)
  const get = (v: Promise<string | undefined>) => v.catch(() => undefined)
  const env = ideEnv(
    {
      HOME: await get($.env.get('HOME')),
      USERPROFILE: await get($.env.get('USERPROFILE')),
      LOCALAPPDATA: await get($.env.get('LOCALAPPDATA')),
      ProgramFiles: await get($.env.get('ProgramFiles')),
      'ProgramFiles(x86)': await get($.env.get('ProgramFiles(x86)')),
      PATH: await get($.env.get('PATH')),
    },
    platform,
  )
  const exists = (p: string) => $.fs.exists(p).catch(() => false)
  const list = (dir: string) => $.fs.list(dir).then(es => es.map(en => en.name), () => [] as string[])
  const exes = (await locateInstalled(exists, env, list)) as Record<string, string>
  const installed = IDES.map(s => s.id).filter(id => Object.hasOwn(exes, id) && supportedOn(id, platform))
  return { platform, home: slash(env.home), installed, exes }
}

async function ensureHost($: EngineInterface): Promise<PulseHost> {
  const known = await read($, hostAtom)
  if (known !== null) return known
  const host = await detectHost($)
  await update($, hostAtom, () => host)
  return host
}

const overridePath = (home: string) => `${home.replace(/\/$/, '')}/${CONFIG_FILE_REL}`

async function readOverride($: EngineInterface, home: string): Promise<Record<string, unknown> | null> {
  if (home === '') return null
  try {
    const raw: unknown = JSON.parse(String(await $.fs.read(overridePath(home))))
    return raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** What a farmpulse user chose at install: that plugin is part of this one now. */
async function farmpulseOptions($: EngineInterface, home: string): Promise<Record<string, unknown> | null> {
  try {
    const s = JSON.parse(String(await $.fs.read(`${home.replace(/\/$/, '')}/.claude/settings.json`)))
    return s.pluginConfigs?.['farmpulse@corpfarm']?.options ?? null
  } catch {
    return null
  }
}

/** The options that differ from their default: an untouched one must not hide an older choice. */
const chosen = (o: PluginOptions) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== DEFAULTS[k as keyof typeof DEFAULTS]))

/** Effective config = defaults ← farmpulse's old options ← userConfig ← ~/.claude/corpfarm/config.json. */
async function reloadConfig($: EngineInterface): Promise<PulseConfig> {
  const host = await ensureHost($)
  const cfg = mergeConfig(DEFAULTS, await farmpulseOptions($, host.home), chosen(userOptions), await readOverride($, host.home)) as PulseConfig
  await update($, configAtom, () => cfg)
  await applyLayout($, cfg)
  await refreshStatus($)
  return cfg
}

async function applyLayout($: EngineInterface, cfg: PulseConfig) {
  if (showsPanel(cfg.layout)) {
    await $.ui.open({ id: PANE, title: 'Session pulse' }).catch(() => null)
    return
  }
  const panes = await $.ui.panes().catch(() => [])
  if (panes.some(p => p.id === PANE)) await $.ui.close({ id: PANE }).catch(() => null)
}

/** The IDE choices this machine offers: auto, the installed IDEs, and claude. */
function ideChoices(host: PulseHost): Array<IdeId | 'auto'> {
  const ids = host.installed.filter(id => id !== 'claude') as IdeId[]
  return ['auto', ...ids, 'claude']
}

const ideLabel = (id: string) =>
  id === 'auto' ? 'Auto (first installed)' : (IDES.find(s => s.id === id)?.label ?? id)

/** Saves one setting to the override file (other keys are kept). */
async function saveSetting($: EngineInterface, key: string, value: unknown): Promise<{ ok: boolean; text: string }> {
  const host = await ensureHost($)
  const raw = (await readOverride($, host.home)) ?? {}
  let v = value
  if (typeof v === 'string') {
    v = v.trim().replace(/^(["'])(.*)\1$/, '$2')
    if (/^pipelineurl$/i.test(key) && /^(none|off|-)$/i.test(String(v))) v = ''
  }
  const res = applySetting(raw as Partial<PulseConfig>, key, v)
  if (!res.ok) return { ok: false, text: res.error }
  const val = res.config[res.key]
  if (res.key === 'ide' && !ideChoices(host).includes(val as IdeId)) {
    return {
      ok: false,
      text: `${String(val)} is not installed on this machine; use one of: ${ideChoices(host).join(', ')}`,
    }
  }
  if (host.home === '') return { ok: false, text: 'no home folder found, so the settings file cannot be written' }
  await $.fs.write(overridePath(host.home), `${JSON.stringify({ ...raw, [res.key]: val }, null, 2)}\n`)
  await reloadConfig($)
  return { ok: true, text: `${res.key} = ${JSON.stringify(val)} (saved to ~/${CONFIG_FILE_REL})` }
}

// ---------------------------------------------------------------- recording

async function sessionFolders($: EngineInterface): Promise<string[]> {
  const cwd = await $.session.cwd().catch(() => '')
  const root = await $.session.root().catch(() => '')
  const extra = await read($, dirsAtom)
  return [cwd, root, ...extra].filter(d => d !== '').map(cleanPath)
}

async function record($: EngineInterface, raw: string, kind: Kind) {
  if ((await read($, configAtom)).showChangedRepos !== true) return
  const host = await ensureHost($)
  const cwd = cleanPath(await $.session.cwd())
  const file = cleanPath(isAbsolute(slash(raw)) ? raw : `${cwd}/${slash(raw)}`)
  const folder = (await sessionFolders($)).find(d => isInside(file, d, host.platform))
  if (folder === undefined) return // outside the session's folders: ignored

  let repoRoot = ''
  for (let dir = dirname(file); dir !== '' && repoRoot === ''; ) {
    if (await $.fs.stat(`${dir.replace(/\/$/, '')}/.git`).then(() => true, () => false)) repoRoot = dir
    const up = dirname(dir)
    dir = up === dir ? '' : up
  }
  const root = repoRoot === '' ? folder : repoRoot
  const merge = (list: readonly RepoChange[]) => mergeChange(list, root, file, kind, host.platform)
  await update($, round, merge)
  await update($, session, merge)
  await markSeen($, file, kind)
  await refreshStatus($)
}

// ---------------------------------------------------------------- git scan
// Edit/Write are recorded as they happen; everything else (Bash, scripts, subagents) is caught by
// `git status` over the repos in the session's folders, against a baseline taken when each repo is first seen.

const MAX_REPOS = 20
const MAX_ENTRIES = 500
const hasGit = ($: EngineInterface, dir: string) =>
  $.fs.stat(`${dir.replace(/\/$/, '')}/.git`).then(() => true, () => false)

/** The repos of a folder: the repo holding it, else the repos directly inside it. */
async function reposIn($: EngineInterface, folder: string): Promise<string[]> {
  for (let dir = folder; dir !== ''; ) {
    if (await hasGit($, dir)) return [dir]
    const up = dirname(dir)
    dir = up === dir ? '' : up
  }
  const kids = await $.fs.list(folder).catch(() => [])
  const out: string[] = []
  for (const k of kids) {
    if (k.kind !== 'dir' || k.name.startsWith('.')) continue
    const dir = `${folder.replace(/\/$/, '')}/${k.name}`
    if (await hasGit($, dir)) out.push(dir)
    if (out.length >= MAX_REPOS) break
  }
  return out
}

/** Parses `git status --porcelain=v1 -z` into repo-relative paths and kinds. */
export function parseStatus(out: string): Array<{ path: string; kind: Kind }> {
  const parts = out.split('\0')
  const res: Array<{ path: string; kind: Kind }> = []
  for (let i = 0; i < parts.length && res.length < MAX_ENTRIES; i++) {
    const e = parts[i] ?? ''
    if (e.length < 4) continue
    const xy = e.slice(0, 2)
    if (xy[0] === 'R' || xy[0] === 'C') i++ // the next entry is the original path
    const kind: Kind = xy.includes('D') ? 'deleted' : xy === '??' || xy[0] === 'A' ? 'created' : 'modified'
    res.push({ path: e.slice(3).replace(/\/$/, ''), kind })
  }
  return res
}

async function scanGit($: EngineInterface) {
  if ((await read($, configAtom)).showChangedRepos !== true) return
  const host = await ensureHost($)
  const roots = new Set<string>()
  for (const f of await sessionFolders($)) for (const r of await reposIn($, f)) roots.add(r)
  const state = await read($, scanAtom)
  const baseline = { ...state.baseline }
  const seen = { ...state.seen }
  const known = new Set(state.roots)
  const found: Array<{ root: string; file: string; kind: Kind }> = []
  for (const root of roots) {
    const ran = await $.process
      .run(['git', '-C', root, 'status', '--porcelain=v1', '-z', '--untracked-files=all'], { timeoutMs: 5000 })
      .catch(() => null)
    if (ran === null || ran.exitCode !== 0) continue
    const first = !known.has(root)
    known.add(root)
    for (const { path, kind } of parseStatus(ran.stdout)) {
      const file = cleanPath(`${root}/${path}`)
      const key = fold(file, host.platform)
      const mtime = kind === 'deleted' ? -1 : await $.fs.stat(file).then(s => s.mtimeMs, () => -1)
      if (first) {
        baseline[key] = mtime // already dirty before this session: only a later change counts
        continue
      }
      if (baseline[key] === mtime || seen[key] === mtime) continue
      seen[key] = mtime
      found.push({ root, file, kind })
    }
  }
  await update($, scanAtom, () => ({ roots: [...known], baseline, seen }))
  for (const c of found) {
    const merge = (list: readonly RepoChange[]) => mergeChange(list, c.root, c.file, c.kind, host.platform)
    await update($, round, merge)
    await update($, session, merge)
  }
  if (found.length > 0) await refreshStatus($)
}

/** Remembers what Edit/Write recorded, so the scan does not count it twice. */
async function markSeen($: EngineInterface, file: string, kind: Kind) {
  const host = await ensureHost($)
  const mtime = kind === 'deleted' ? -1 : await $.fs.stat(file).then(s => s.mtimeMs, () => -1)
  await update($, scanAtom, s => ({ ...s, seen: { ...s.seen, [fold(file, host.platform)]: mtime } }))
}

export function mergeChange(
  list: readonly RepoChange[],
  root: string,
  file: string,
  kind: Kind,
  platform: Platform,
): RepoChange[] {
  const same = (a: string, b: string) => fold(a, platform) === fold(b, platform)
  const cur = list.find(r => same(r.root, root)) ?? {
    name: basename(root) || root,
    root,
    last: file,
    created: [],
    modified: [],
    deleted: [],
  }
  const drop = (xs: string[]) => xs.filter(f => !same(f, file))
  const wasCreated = cur.created.some(f => same(f, file))
  // a file created then edited stays "created"
  const final: Kind = kind === 'modified' && wasCreated ? 'created' : kind
  const next: RepoChange = {
    ...cur,
    last: file,
    created: drop(cur.created),
    modified: drop(cur.modified),
    deleted: drop(cur.deleted),
  }
  next[final] = [...next[final], file]
  return [...list.filter(r => !same(r.root, root)), next].sort((a, b) => a.name.localeCompare(b.name))
}

// ---------------------------------------------------------------- opening a repo

async function openRepo($: EngineInterface, repo: RepoChange) {
  const cfg = await read($, configAtom)
  const host = await ensureHost($)
  const t = theme(cfg.theme)
  const ide = resolveIde(cfg.ide, host.installed as IdeId[], host.platform)
  let text: string
  if (ide !== 'claude') {
    const argv = openCommand(ide, host.exes[ide] ?? '', repo.root, host.platform)
    const ran = argv === null ? null : await $.process.run(argv, { timeoutMs: 8000 }).catch(() => null)
    if (ran !== null && ran.exitCode === 0) {
      await update($, note, () => `${t.icons.open} ${t.words.opened} ${repo.name} in ${ideLabel(ide)}`)
      return
    }
    text = `${t.icons.note} ${t.words.openFailed}: ${repo.name} in ${ideLabel(ide)}, showing it in Claude instead`
  } else {
    text = `${t.icons.view} ${repo.name} is shown in Claude`
  }
  // claude, or a failed launch: the repo pane inside Claude (the API has no "open folder" call)
  await update($, repoView, () => repo)
  const opened = await $.ui.open({ id: REPO_PANE, title: repo.name }).catch(() => ({ isPlaced: false }))
  if (!opened.isPlaced) text += ` (no pane here; folder: ${repo.root})`
  await update($, note, () => text)
}

// ---------------------------------------------------------------- drawing

/** Per-theme wording on top of ui-kit's: headings and moods. */
const CABBAGE = { title: 'Session pulse', round: 'This round', session: 'This session', working: 'baking...', idle: 'nothing this round' }
const FLAVOUR: Record<PulseConfig['theme'], { title: string; round: string; session: string; working: string; idle: string }> = {
  sakura: CABBAGE,
  night: CABBAGE,
  modern: { title: 'Session pulse', round: 'This round', session: 'Whole session', working: 'working…', idle: 'nothing this round' },
  playful: {
    title: '🦄 Session buddy',
    round: '🍭 This round',
    session: '🧺 Whole session',
    working: 'Claude is busy baking 🧁',
    idle: 'snack break, nothing yet 🍪',
  },
  clean: { title: 'Session pulse', round: 'This round', session: 'Whole session', working: 'working...', idle: 'no changes this round' },
  neon: { title: '✦ Session pulse ✦', round: '⚡ This round', session: '✦ Whole session', working: 'transmitting…', idle: 'no signal this round' },
}

/** Neon glows on a dark field; the others keep the surface's own background. */
const backdrop = (t: Theme) => (t.name === 'neon' ? { backgroundColor: '#0b0016' } : t.design ? { backgroundColor: t.design.bg } : {})

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const fileCount = (list: readonly RepoChange[]) =>
  list.reduce((n, r) => n + r.created.length + r.modified.length + r.deleted.length, 0)
const summary = (list: readonly RepoChange[]) => `${plural(list.length, 'repo')} · ${plural(fileCount(list), 'file')}`

export const pipelineHref = (template: string, repo: string) =>
  template === '' ? null : template.split('{repo}').join(encodeURIComponent(repo))

type Usage = Awaited<ReturnType<EngineInterface['session']['usage']>>

const NO_LIMIT = 'Organization limit: Claude Code does not share it with plugins on this account. Set your own: /farm-settings monthlyBudget 100'

function limitRows(usage: Usage | null, now: number) {
  return (usage?.rateLimits ?? []).map(l => {
    const left = Math.max(0, Math.round(100 - l.percentUsed))
    const label =
      l.kind === 'five_hour' ? '5-hour limit' : l.kind === 'seven_day' ? 'Weekly limit' : l.kind === 'spend_limit' ? 'Organization limit' : l.kind.replace(/_/g, ' ')
    const mins = l.resetsAt === undefined ? null : Math.max(0, Math.round((Date.parse(l.resetsAt) - now) / 60000))
    const reset =
      mins === null
        ? ''
        : mins >= 2880
          ? ` · resets in ${Math.floor(mins / 1440)}d ${Math.floor((mins % 1440) / 60)}h`
          : mins >= 60
            ? ` · resets in ${Math.floor(mins / 60)}h ${mins % 60}m`
            : ` · resets in ${mins}m`
    return { key: l.kind, label, left, reset }
  })
}

/** Claude Code's limits, then the user's own monthly budget unless Claude Code gave the organization's. */
async function allLimits($: EngineInterface, usage: Usage | null, now: number) {
  const rows = limitRows(usage, now)
  const spend = await read($, monthAtom)
  const own = budgetRow((await read($, configAtom)).monthlyBudget ?? 0, spend.month === monthOf(now) ? spend.total : 0)
  if (own === null || rows.some(r => r.key === 'spend_limit')) return rows
  return [...rows, { key: 'budget', label: 'Monthly budget', left: own.left, reset: ` · ${own.note}` }]
}

/** Writes the month's ledger, which every chat on this computer shares, and shows its total here. */
async function writeSpend($: EngineInterface, change: (raw: unknown, now: number) => Ledger) {
  const now = await $.clock.now()
  for (let i = 0; i < 5; i++) {
    const held = await $.store.get('spend', { isVersioned: true })
    const next = change(held.value, now)
    if ((await $.store.set('spend', next, { ifVersion: held.version })).isSet) {
      await update($, monthAtom, () => ({ month: next.month, total: next.total }))
      return
    }
  }
}

async function countSpend($: EngineInterface) {
  const usage = await $.session.usage()
  if (usage.cost === undefined) return
  const chat = { id: await $.session.id(), usd: usage.cost.usd, startedAt: usage.startedAt }
  await writeSpend($, (raw, now) => addSpend(raw, { ...chat, now }))
}

/** `monthSpent`: the user corrects the running total, for example from Claude's usage page. */
async function saveSpent($: EngineInterface, value: string): Promise<{ ok: boolean; text: string }> {
  const usd = value.trim() === '' ? undefined : validateValue('monthlyBudget', value)
  if (typeof usd !== 'number') return { ok: false, text: `invalid monthSpent "${value}"; use dollars, like 42.50` }
  await writeSpend($, (raw, now) => setSpent(raw, usd, now))
  return { ok: true, text: `spent this month = $${usd.toFixed(2)}, counting on from there` }
}

const contextLeft = (usage: Usage | null) =>
  usage?.context.percent === undefined ? null : Math.max(0, Math.round(100 - usage.context.percent))

/** Joins the non-empty parts with a space (clean's icons are empty strings). */
const gl = (...parts: Array<string | number>) => parts.filter(p => p !== '').join(' ')


/** The farm at work, or the result waiting for the user; null when there is neither. */
async function farmView($: EngineInterface): Promise<FarmView | null> {
  return activeFarm({ run: await read($, farmRun), workers: await read($, farmWorkers), plan: await read($, farmPlan), now: await $.clock.now() })
}

/** The row above the prompt: one quiet line, context left and money spent. All else is in the pane. */
async function drawBand($: EngineInterface, e: DrawEvent) {
  await read($, statsAtom) // session.measure rewrites it, so the row redraws as the figures move
  const usage = await $.session.usage().catch(() => null)
  const { Text } = $.ui.resolve(e)
  const ctx = contextLeft(usage)
  const t = theme((await read($, configAtom)).theme)
  if (t.design) {
    const columns = (e as { props?: { bodyColumns?: number } }).props?.bodyColumns ?? 80
    return cabbageRow($.ui.resolve(e), t, { left: ctx, spent: usage?.cost === undefined ? null : `$${usage.cost.usd.toFixed(2)}`, columns })
  }
  const parts = [ctx === null ? 'context shows after the first reply' : `${ctx}% context left`, usage?.cost === undefined ? '' : `$${usage.cost.usd.toFixed(2)} spent`].filter(Boolean)
  const isLow = ctx !== null && ctx <= 20
  return (
    <Text key="corpfarm-band" dimColor={!isLow} color={isLow ? 'red' : undefined} wrap="truncate-end">
      {` ${parts.join(' · ')}`}
    </Text>
  )
}

/** A button of the panel speaks for the user: the review skill takes it from there. */
async function sayFor($: EngineInterface, text: string) {
  void $.prompt.submit({ text, asUser: true }).catch(() => undefined)
}

async function draw($: EngineInterface, e: DrawEvent, isWorking: boolean) {
  const cfg = await read($, configAtom)
  const stats = await read($, statsAtom)
  const message = await read($, note)
  const now = await $.clock.now()
  const usage = await $.session.usage().catch(() => null)
  const t = theme(cfg.theme)
  const f = FLAVOUR[t.name]
  const { Box, Text, Button, Link } = $.ui.resolve(e)
  const minutes = stats.startedAt === 0 ? 0 : Math.round((now - stats.startedAt) / 60000)
  const limits = await allLimits($, usage, now)
  const ctx = contextLeft(usage)
  const ic = t.icons
  const isClean = t.name === 'clean'
  const roundList = cfg.showChangedRepos ? await read($, round) : []
  const sessionList = cfg.showChangedRepos ? await read($, session) : []


  const repoRow = (id: string, r: RepoChange) => {
    const href = pipelineHref(cfg.pipelineUrl, r.name)
    return (
      <Box key={`${id}-${r.root}`} gap={2} paddingLeft={2} flexWrap="wrap">
        <Button key={`${id}-open-${r.root}`} onPress={() => openRepo($, r)}>
          {gl(ic.repo, r.name)}
        </Button>
        {r.created.length > 0 && <Text color={t.ok} bold>{gl(ic.new, r.created.length, 'new')}</Text>}
        {r.modified.length > 0 && <Text color={t.warn} bold>{gl(ic.edit, r.modified.length, 'edited')}</Text>}
        {r.deleted.length > 0 && <Text color={t.bad} bold>{gl(ic.del, r.deleted.length, 'deleted')}</Text>}
        {href !== null && <Link href={href}>{gl(ic.pipeline, t.label('Pipeline'))}</Link>}
      </Box>
    )
  }

  const section = (id: string, title: string, color: string, empty: string, list: readonly RepoChange[]) => (
    <Box key={id} flexDirection="column">
      {!isClean && (
        <Text bold color={color}>
          {t.label(title)}
          <Text color={t.muted}>{list.length === 0 ? '' : `  ${summary(list)}`}</Text>
        </Text>
      )}
      {isClean && list.length > 0 && <Text color={t.muted}>{summary(list)}</Text>}
      {list.length === 0 && <Text color={t.muted}>{`${isClean ? '' : '   '}${empty}`}</Text>}
      {list.map(r => repoRow(id, r))}
    </Box>
  )

  const view = await farmView($)
  const farmBlock = view !== null && (
    <Box key="farm" flexDirection="column">
      <Text bold color={t.accent}>{`${view.title} · ${view.badge}`}</Text>
      {view.total > 0 && <Text color={t.info}>{`${view.unit === 'step' ? `${t.bar((view.done / view.total) * 100)} ` : ''}${farmProgress(view)} · ${view.time}`}</Text>}
      {view.stages.length > 0 && <Text color={t.muted}>{view.stages.map(s => `${ic[s.state]} ${s.name}`).join('  ')}</Text>}
      {view.rows.map((r, i) => (
        <Text key={`farm-${i}`} color={r.tone === 'ink' ? undefined : t[r.tone]}>
          {r.text}
        </Text>
      ))}
      {view.levels.map(l => (
        <Box key={l.name} flexDirection="column">
          <Text bold>{l.name}</Text>
          {l.seats.map((s, i) => (
            <Text key={`${s.name}-${i}`} color={s.state === 'run' ? t.warn : s.state === 'fail' ? t.bad : s.state === 'stop' ? t.muted : t.ok}>
              {`${ic[({ run: 'running', done: 'passed', fail: 'failed', stop: 'idle' } as const)[s.state]]} ${seatText(s)} ${s.time}`}
            </Text>
          ))}
          {l.resting.length > 0 && <Text color={t.muted}>{`resting: ${l.resting.join(', ')}`}</Text>}
        </Box>
      ))}
      <Text color={t.muted}>{view.ask}</Text>
      {view.actions.map(a => (
        <Button key={a.key} variant="primary" onPress={() => sayFor($, a.text)}>
          {a.label}
        </Button>
      ))}
    </Box>
  )
  const costText = usage?.cost === undefined ? null : gl(ic.cost, `$${usage.cost.usd.toFixed(2)}`)
  const counters = [gl(ic.turns, plural(stats.turns, 'turn')), gl(ic.tools, plural(stats.tools, 'tool call')), gl(ic.time, `${minutes}m`)].join(' · ')
  const roundTitle = isWorking ? `${f.round} (${f.working})` : f.round

  if (t.design) {
    const gauges = [
      { key: 'context', label: 'Chat memory', left: ctx, note: ctx === null ? 'shows after the first reply' : 'room left before this chat is full' },
      ...limits.map(l => ({ key: l.key, label: l.label, left: l.left, note: l.key === 'budget' ? l.reset.replace(/^ · /, '') : `${l.key === 'spend_limit' ? 'what you can still spend' : 'how much Claude you can still use'}${l.reset.replace(/^ · /, ', ')}` })),
    ]
    const files = (r: RepoChange) => [...r.created.map(f => `new: ${f}`), ...r.modified.map(f => `edited: ${f}`), ...r.deleted.map(f => `deleted: ${f}`)]
    return cabbagePane($.ui.resolve(e), t, {
      title: f.title,
      counters: [usage?.cost === undefined ? '' : `$${usage.cost.usd.toFixed(2)} spent`, `${plural(stats.turns, 'message')} from you`, `${plural(stats.tools, 'action')} by Claude`, `${minutes} min`].filter(Boolean).join(' · '),
      gauges,
      // Claude Code gives a plugin the organization's limit only behind a Claude apps gateway: say so, never a blank bar.
      noLimit: ctx !== null && limits.length === 0,
      onBudget: () => $.ui.open({ id: SETTINGS_PANE, title: 'Pulse settings' }),
      repos: cfg.showChangedRepos
        ? sessionList.map(r => ({ key: r.root, name: r.name, files: files(r), href: pipelineHref(cfg.pipelineUrl, r.name), onOpen: () => openRepo($, r) }))
        : null,
      roundText: `Since your last message: ${plural(fileCount(roundList), 'file')}`,
      view,
      message,
      columns: (e as { props?: { bodyColumns?: number } }).props?.bodyColumns ?? 40,
      onTheme: () => saveSetting($, 'theme', t.name === 'night' ? 'sakura' : 'night'),
      onSay: text => sayFor($, text),
    })
  }

  if (isClean) {
    const width = Math.max(10, ((e as { props?: { bodyColumns?: number } }).props?.bodyColumns ?? 40) - 2)
    const rule = (k: string) => <Text key={k} color={t.muted}>{'─'.repeat(width)}</Text>
    return (
      <Box flexDirection="column" paddingX={1} {...backdrop(t)}>
        {farmBlock}
        {view !== null && rule('rule-farm')}
        <Box flexDirection="column">
          <Text color={t.info}>{counters}</Text>
          {costText !== null && <Text color={t.muted}>{`${costText} this session`}</Text>}
          {limits.map(l => (
            <Text key={l.key} color={t.tone(l.left)}>
              {gl(ic.usage, l.label, t.bar(l.left), `${l.left}%`, t.words.left)}
              <Text color={t.muted}>{l.reset}</Text>
            </Text>
          ))}
          {ctx !== null && <Text color={t.tone(ctx)}>{gl(ic.context, 'Chat memory', t.bar(ctx), `${ctx}%`, t.words.left)}</Text>}
          {ctx !== null && limits.length === 0 && <Text color={t.muted}>{NO_LIMIT}</Text>}
        </Box>
        {cfg.showChangedRepos && rule('rule-session')}
        {cfg.showChangedRepos && section('session', f.session, t.info, t.words.nothingChanged, sessionList)}
        {cfg.showChangedRepos && rule('rule-round')}
        {cfg.showChangedRepos && section('round', roundTitle, t.accent, isWorking ? f.working : f.idle, roundList)}
        {message !== null && rule('rule-note')}
        {message !== null && <Text color={t.info}>{message}</Text>}
      </Box>
    )
  }

  return (
    <Box flexDirection="column" gap={1} paddingX={1} {...backdrop(t)}>
      {farmBlock}
      <Box flexDirection="column">
        <Text bold color={t.accent}>
          {t.label(f.title)}
        </Text>
        <Text color={t.info}>{counters}</Text>
        {costText !== null && <Text color={t.muted}>{`${costText} this session`}</Text>}
        {limits.map(l => (
          <Text color={t.tone(l.left)}>
            {`${ic.usage} ${l.label} ${t.bar(l.left)} ${l.left}% ${t.words.left}`}
            <Text color={t.muted}>{l.reset}</Text>
          </Text>
        ))}
        {ctx !== null && <Text color={t.tone(ctx)}>{`${ic.context} Chat memory ${t.bar(ctx)} ${ctx}% ${t.words.left}`}</Text>}
        {ctx !== null && limits.length === 0 && <Text color={t.muted}>{NO_LIMIT}</Text>}
      </Box>
      {cfg.showChangedRepos && section('session', f.session, t.info, t.words.nothingChanged, sessionList)}
      {cfg.showChangedRepos && section('round', roundTitle, t.accent, isWorking ? f.working : f.idle, roundList)}
      {message !== null && <Text color={t.info}>{message}</Text>}
    </Box>
  )
}

async function drawSettings($: EngineInterface, e: DrawEvent) {
  const cfg = await read($, configAtom)
  const host = await ensureHost($)
  const message = await read($, note)
  const t = theme(cfg.theme)
  const { Box, Text, Button, Select, Input } = $.ui.resolve(e)
  const save = async (key: string, value: unknown) => {
    const res = await saveSetting($, key, value)
    await update($, note, () => `${res.ok ? t.icons.done : t.icons.blocked} ${res.text}`)
  }
  return (
    <Box flexDirection="column" gap={1} paddingX={1} {...backdrop(t)}>
      <Text bold color={t.accent}>
        {t.label('Pulse settings')}
      </Text>
      <Text color={t.muted}>{`Saved to ~/${CONFIG_FILE_REL}.`}</Text>
      <Select
        key="set-theme"
        label="Theme"
        options={THEMES.map(v => ({ value: v }))}
        value={cfg.theme}
        onSelect={v => void save('theme', v)}
      />
      <Select
        key="set-layout"
        label="Layout"
        options={LAYOUTS.map(v => ({ value: v, label: v === 'panel' ? 'panel (side pane)' : v === 'band' ? 'band (above the prompt)' : 'both' }))}
        value={cfg.layout}
        onSelect={v => void save('layout', v)}
      />
      <Select
        key="set-ide"
        label="IDE"
        options={ideChoices(host).map(v => ({ value: v, label: ideLabel(v) }))}
        value={ideChoices(host).includes(cfg.ide) ? cfg.ide : 'auto'}
        onSelect={v => void save('ide', v)}
      />
      <Button key="set-repos" onPress={() => save('showChangedRepos', !cfg.showChangedRepos)}>
        {`Changed repos: ${cfg.showChangedRepos ? 'on' : 'off'}`}
      </Button>
      <Input
        key="set-pipeline"
        label="Pipeline URL"
        placeholder="https://ci.example.com/job/{repo}/ (empty = none)"
        value={cfg.pipelineUrl}
        onSubmit={v => void save('pipelineUrl', v)}
      />
      <Input
        key="set-budget"
        label="Monthly budget in dollars"
        placeholder="100 (empty = none)"
        value={cfg.monthlyBudget ? String(cfg.monthlyBudget) : ''}
        onSubmit={v => void save('monthlyBudget', v)}
      />
      {cfg.monthlyBudget > 0 && (
        <Input
          key="set-spent"
          label="Spent so far this month"
          placeholder="copy it from Claude's usage page to be exact"
          value=""
          onSubmit={async v => {
            const res = await saveSpent($, v)
            await update($, note, () => `${res.ok ? t.icons.done : t.icons.blocked} ${res.text}`)
          }}
        />
      )}
      {message !== null && <Text color={t.info}>{message}</Text>}
    </Box>
  )
}

async function drawRepo($: EngineInterface, e: DrawEvent) {
  const repo = await read($, repoView)
  const t = theme((await read($, configAtom)).theme)
  const { Box, Text, Markdown } = $.ui.resolve(e)
  if (repo === null) {
    return (
      <Box paddingX={1}>
        <Text color={t.muted}>No repo picked.</Text>
      </Box>
    )
  }
  const rows = [
    ...repo.created.map(f => `- ${t.icons.new} \`${f}\``),
    ...repo.modified.map(f => `- ${t.icons.edit} \`${f}\``),
    ...repo.deleted.map(f => `- ${t.icons.del} \`${f}\``),
  ]
  return (
    <Box flexDirection="column" paddingX={1} {...backdrop(t)}>
      <Text bold color={t.accent}>{`${t.icons.repo} ${t.label(repo.name)}`}</Text>
      <Text color={t.muted}>{repo.root}</Text>
      <Markdown text={rows.length === 0 ? '_no files_' : rows.join('\n')} />
    </Box>
  )
}

// ---------------------------------------------------------------- text output

function line(list: readonly RepoChange[], t: Theme) {
  const sum = (pick: (r: RepoChange) => number) => list.reduce((n, r) => n + pick(r), 0)
  return list.length === 0
    ? t.words.nothingChanged
    : `${summary(list)} (${t.icons.new}${sum(r => r.created.length)} ${t.icons.edit}${sum(r => r.modified.length)} ${t.icons.del}${sum(r => r.deleted.length)})`
}

// one line under the prompt, for surfaces other than the terminal
async function refreshStatus($: EngineInterface) {
  const surfaces = await $.session.surfaces().catch(() => [])
  if (!surfaces.some(s => s !== 'terminal')) return
  const cfg = await read($, configAtom)
  const t = theme(cfg.theme)
  if (cfg.showChangedRepos) {
    $.ui.status(`${plural(fileCount(await read($, session)), 'file')} changed in this chat · ${fileCount(await read($, round))} since your last message`)
  } else {
    const stats = await read($, statsAtom)
    $.ui.status(`${t.label(FLAVOUR[t.name].title)}: ${plural(stats.turns, 'turn')} · ${plural(stats.tools, 'tool call')}`)
  }
}

async function report($: EngineInterface) {
  const cfg = await read($, configAtom)
  const t = theme(cfg.theme)
  const f = FLAVOUR[t.name]
  const stats = await read($, statsAtom)
  const usage = await $.session.usage().catch(() => null)
  const now = await $.clock.now()
  const minutes = stats.startedAt === 0 ? 0 : Math.round((now - stats.startedAt) / 60000)
  const out = [`${t.label(f.title)}: ${plural(stats.turns, 'turn')} · ${plural(stats.tools, 'tool call')} · ${minutes}m`]
  if (usage?.cost !== undefined) out.push(`${t.icons.cost} $${usage.cost.usd.toFixed(2)} this session`)
  const limits = await allLimits($, usage, now)
  for (const l of limits) out.push(`${t.icons.usage} ${l.label}: ${t.bar(l.left)} ${l.left}% ${t.words.left}${l.key === 'budget' ? l.reset : ''}`)
  const ctx = contextLeft(usage)
  if (ctx !== null) out.push(`${t.icons.context} Chat memory: ${t.bar(ctx)} ${ctx}% ${t.words.left}`)
  if (cfg.showChangedRepos) {
    const repoLines = (list: readonly RepoChange[]) =>
      list.map(r => `  ${t.icons.repo} ${r.name}  ${r.created.length} new · ${r.modified.length} edited · ${r.deleted.length} deleted`)
    const s = await read($, session)
    const r = await read($, round)
    out.push('', `${t.label(f.session)}: ${line(s, t)}`, ...repoLines(s), `${t.label(f.round)}: ${line(r, t)}`, ...repoLines(r))
  }
  if (ctx !== null && limits.length === 0) out.push(NO_LIMIT)
  const lines = farmLines(await farmView($), t)
  if (lines.length > 0) out.unshift(...lines, '')
  return out.join('\n')
}

function settingsText(cfg: PulseConfig, host: PulseHost) {
  return [
    `theme: ${cfg.theme}   (${THEMES.join(' | ')})`,
    `layout: ${cfg.layout}   (${LAYOUTS.join(' | ')})`,
    `ide: ${cfg.ide}   (${ideChoices(host).join(' | ')})`,
    `showChangedRepos: ${cfg.showChangedRepos}`,
    `pipelineUrl: ${cfg.pipelineUrl === '' ? '(none)' : cfg.pipelineUrl}`,
    `monthlyBudget: ${cfg.monthlyBudget > 0 ? `$${cfg.monthlyBudget}` : '(none)'}   (monthSpent <dollars> corrects what was spent so far)`,
    `Change one with /farm-settings <key> <value>, e.g. /farm-settings theme neon`,
  ].join('\n')
}


const failed = (err: unknown) => ({ text: `corpfarm: ${err instanceof Error ? err.message : String(err)}` })

async function pulseCommand($: EngineInterface) {
  const cfg = await read($, configAtom)
  const text = await report($)
  if (!showsPanel(cfg.layout)) return { text }
  const opened = await $.ui.open({ id: PANE, title: 'Session pulse' })
  return { text: opened.isPlaced ? text : `(No pane here: ${opened.reason})\n\n${text}` }
}

async function settingsCommand($: EngineInterface, args: string) {
  const cfg = await reloadConfig($) // the file may have been edited by hand
  const host = await ensureHost($)
  const m = /^\s*(\S+)(?:\s+([\s\S]*))?$/.exec(args)
  if (m === null) {
    const opened = await $.ui.open({ id: SETTINGS_PANE, title: 'Pulse settings' }).catch(() => ({ isPlaced: false }))
    return { text: `${opened.isPlaced ? 'Settings pane opened.\n\n' : ''}${settingsText(cfg, host)}` }
  }
  const value = (m[2] ?? '').trim()
  if (value === '' && !/^pipelineurl$/i.test(m[1] ?? '')) {
    return { text: `Give a value: /farm-settings ${m[1]} <value>\n\n${settingsText(cfg, host)}` }
  }
  const res = /^monthspent$/i.test(m[1] ?? '') ? await saveSpent($, value) : await saveSetting($, m[1] ?? '', value)
  await update($, note, () => null)
  return { text: res.ok ? `Saved: ${res.text}` : `Not saved: ${res.text}` }
}

async function newRound($: EngineInterface) {
  await update($, round, () => [])
  await update($, note, () => null)
  await update($, statsAtom, s => ({ ...s, turns: s.turns + 1 }))
  await refreshStatus($)
}

/** Tools that never change files: no git scan after them. */
const READ_ONLY = new Set(['Read', 'Grep', 'Glob', 'LS', 'WebFetch', 'WebSearch', 'TodoWrite', 'ToolSearch', 'AskUserQuestion'])

const isFileTool = (tool: string) => tool === 'Edit' || tool === 'Write' || tool === 'NotebookEdit'

/** Counts the call; for Write, whether the file existed before (created vs modified). */
async function beforeTool($: EngineInterface, tool: string, raw: unknown): Promise<boolean> {
  await update($, statsAtom, s => ({ ...s, tools: s.tools + 1 }))
  return tool === 'Write' && typeof raw === 'string' ? $.fs.stat(raw).then(() => true, () => false) : true
}

async function afterTool($: EngineInterface, tool: string, raw: unknown, command: unknown, existed: boolean) {
  if (isFileTool(tool) && typeof raw === 'string') {
    await record($, raw, existed ? 'modified' : 'created')
  } else if (tool === 'Bash' && typeof command === 'string') {
    // a plain `rm` / `git rm` of explicit paths
    const m = /^\s*(?:git\s+)?rm\s+(.+?)\s*$/.exec(command)
    if (m !== null && !/[;&|`$*]/.test(m[1] ?? '')) {
      for (const p of (m[1] ?? '').split(/\s+/).filter(a => !a.startsWith('-'))) {
        await record($, p.replace(/^["']|["']$/g, ''), 'deleted')
      }
    }
  }
}

// ---------------------------------------------------------------- hooks

export const register: Register = (on, options) => {
  userOptions = options ?? {}

  on('session.start', async ($, e, next) => {
    const startedAt = await $.clock.now()
    await update($, statsAtom, s => ({ ...s, startedAt: s.startedAt === 0 ? startedAt : s.startedAt }))
    for (const spec of [
      { name: 'pulse', description: 'Show the session pulse: cost, usage, context, changed repos and the farm' },
      { name: 'hud', description: 'Open the farm panel' },
      { name: 'farm-settings', description: 'Farmpulse settings: theme, layout, IDE, repos, pipeline', argumentHint: '[key value]' },
    ]) {
      await $.command.register(spec).catch(() => null) // a name already taken throws
    }
    await update($, hostAtom, () => null) // re-detect: IDEs may have been installed since
    await reloadConfig($)
    await countSpend($).catch(() => undefined)
    await start($).catch(() => undefined)
    await scanGit($).catch(() => undefined) // baseline: what is already dirty is not this session's
    return next(e)
  })

  // Desktop connects after the session starts: place the pane then too
  on('session.attach', { surface: 'desktop' }, async ($, e, next) => {
    await applyLayout($, await read($, configAtom))
    await refreshStatus($)
    return next(e)
  })

  // extra session directories (/add-dir): files there count as inside the session's folder
  on('classic.DirectoryAdded', async ($, e, next) => {
    const dir = cleanPath(e.directory)
    await update($, dirsAtom, list => (list.includes(dir) ? list : [...list, dir])).catch(() => undefined)
    return next(e)
  }).catch(($, e, next) => next(e))

  on('session.measure', async ($, e, next) => {
    await update($, statsAtom, s => ({ ...s })) // usage moved: redraw the readers
    if (e.changed.includes('cost')) await countSpend($).catch(() => undefined)
    return next(e)
  })

  on('command.run', { command: 'pulse' }, async $ => pulseCommand($).catch(failed)).catch(($, e, next) =>
    next.called ? next(e) : { text: 'corpfarm: /pulse failed' },
  )

  on('command.run', { command: 'hud' }, async $ => pulseCommand($).catch(failed)).catch(($, e, next) =>
    next.called ? next(e) : { text: 'corpfarm: /hud failed' },
  )

  on('command.run', { command: 'farm-settings' }, async ($, e) => settingsCommand($, e.args).catch(failed)).catch(($, e, next) =>
    next.called ? next(e) : { text: 'corpfarm: /farm-settings failed' },
  )

  on('prompt.submit', async ($, e, next) => {
    await newRound($).catch(() => undefined)
    await track($, String(e.text ?? '')).catch(() => undefined)
    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    settle($, !(e as { agentId?: string }).agentId)
    return next(e)
  })

  on('agent.spawn', async ($, e, next) => {
    const out = await next(e)
    await remember($, e.workflow?.runId).catch(() => undefined)
    return out
  }).catch(($, e, next) => next(e))

  on('tool.call', async ($, e, next) => {
    const input = e as unknown as { file_path?: unknown; notebook_path?: unknown; command?: unknown }
    const raw = input.file_path ?? input.notebook_path
    const existed = await beforeTool($, e.tool, raw).catch(() => true)
    const ran = await next(e)
    if (ran.deny === undefined && ran.isError !== true) {
      await afterTool($, e.tool, raw, input.command, existed).catch(() => undefined) // best effort
      if (!isFileTool(e.tool) && !READ_ONLY.has(e.tool)) await scanGit($).catch(() => undefined)
    }
    return ran
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const other = await next(e)
    const cfg = await read($, configAtom)
    if (e.props.hasSurvey || !showsBand(cfg.layout)) return other
    const { Box } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {other ?? null}
        {await drawBand($, e).catch(() => null)}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const cfg = await read($, configAtom)
    const { Text } = $.ui.resolve(e)
    if (!showsPanel(cfg.layout)) {
      return <Text dimColor>{`The pane is off (layout: ${cfg.layout}). /farm-settings layout both turns it on.`}</Text>
    }
    return draw($, e, false).catch(() => <Text dimColor>corpfarm could not draw</Text>)
  })

  on('ui.render', { component: 'Pane', requestId: SETTINGS_PANE }, async ($, e) => drawSettings($, e))
  on('ui.render', { component: 'Pane', requestId: REPO_PANE }, async ($, e) => drawRepo($, e))
}
