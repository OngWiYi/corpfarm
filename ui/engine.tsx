import { atom, read } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import * as config from './lib/config.mjs'
import * as model from './lib/model.mjs'
import * as settings from './lib/settings.mjs'

// The shared farm UI engine. It owns the one pane; plugins only publish state.
//   dreamfarm     -> atom { plugin: 'dreamfarm', key: 'workers' }  (Worker[]: id, role, task, state run|done|fail|stop)
//   manifestfarm  -> atom { plugin: 'manifestfarm', key: 'plan' }  ({ title, steps: [{ title, owner, state, gate?: { passed } }] })
// A plugin counts as installed when its state is published.
// The lib/*.mjs modules are pure. All I/O (config file, IDE detection) happens here, through $.

const PANE = 'farm-ui'
// 'unset' tells a plugin that never published apart from one that published null (no plan yet).
const UNSET = 'unset'
const workers = atom({ plugin: 'dreamfarm', key: 'workers' } as any, UNSET as any)
const plan = atom({ plugin: 'manifestfarm', key: 'plan' } as any, UNSET as any)
// Both plugins ship a copy of this engine. The first to start registers /farm-settings and owns the pane; a later copy does nothing.
let isActive = false
let cfg: { theme: string; layout: string; ide: string } = { ...config.DEFAULTS }

// ---------------------------------------------------------------- machine access (the only I/O)

type Env = { platform: string; home: string; path: string; pathext: string }

async function machine($: EngineInterface): Promise<Env> {
  const get = (v: Promise<string | undefined>) => v.catch(() => undefined)
  const isWin = (await get($.env.get('OS'))) === 'Windows_NT'
  const userProfile = await get($.env.get('USERPROFILE'))
  const home = (isWin ? (userProfile ?? (await get($.env.get('HOME')))) : ((await get($.env.get('HOME'))) ?? userProfile)) ?? ''
  const path = (await get($.env.get('PATH'))) ?? (await get($.env.get('Path'))) ?? ''
  const pathext = (await get($.env.get('PATHEXT'))) ?? ''
  let platform = isWin ? 'win32' : 'linux'
  if (!isWin && (await $.fs.exists('/System/Library/CoreServices/SystemVersion.plist').catch(() => false))) platform = 'darwin'
  return { platform, home, path, pathext }
}

async function loadConfig($: EngineInterface, env?: Env) {
  const m = env ?? (await machine($))
  if (m.home === '') return { ...config.DEFAULTS }
  const text = await $.fs.read(config.configPath(m.home)).then(
    t => String(t),
    () => '',
  )
  return config.parse(text)
}

async function refresh($: EngineInterface) {
  cfg = await loadConfig($).catch(() => ({ ...config.DEFAULTS }))
}

// /farm-settings: read the file, detect IDEs, run the pure command, write when it says so.
async function settingsCommand($: EngineInterface, args: string): Promise<{ ok: boolean; text: string }> {
  const env = await machine($)
  if (env.home === '') return { ok: false, text: 'no home folder found, so the settings file cannot be read or written' }
  const file = config.configPath(env.home)
  const current = await loadConfig($, env)
  const detected = await config.detectIdes(env, (p: string) => $.fs.exists(p))
  const r = settings.run(args, { cfg: current, detected, file }) as { ok: boolean; text: string; next?: typeof cfg }
  if (r.ok && r.next) await $.fs.write(file, config.serialize(r.next))
  await refresh($)
  return { ok: r.ok, text: r.text }
}

// ---------------------------------------------------------------- drawing

async function snapshot($: EngineInterface) {
  const w = await read($, workers)
  const p = await read($, plan)
  const installed = { dreamfarm: w !== UNSET, manifestfarm: p !== UNSET }
  return model.build({ installed, workers: w === UNSET ? [] : w ?? [], plan: p === UNSET ? null : p }, cfg)
}

// Opens the side pane when the layout wants it. The band is drawn by the AbovePrompt hook below.
async function show($: EngineInterface): Promise<string> {
  if (cfg.layout === 'band') return 'band only'
  try {
    const r = await $.ui.open({ id: PANE, title: 'Farm', columns: 46 })
    return r.isPlaced ? 'pane shown' : 'pane opened but not placed'
  } catch (err) {
    return `failed: ${String((err as Error).message ?? err).slice(0, 120)}`
  }
}
const TONE: Record<string, string> = { accent: 'accent', ok: 'ok', warn: 'warn', bad: 'bad', muted: 'muted' }

async function render($: EngineInterface, e: any) {
  const { Box, Text } = $.ui.resolve(e)
  const m = await snapshot($)
  const c = m.colors
  return (
    <Box flexDirection="column" borderStyle="round" borderColor={c.accent} paddingX={1}>
      <Text bold color={c.accent}>
        {m.header}
      </Text>
      {m.sections.length === 0 && <Text color={c.muted}>no farm plugin installed</Text>}
      {m.sections.map((s: any) => (
        <Box key={s.title} flexDirection="column">
          <Text bold>{s.title.toUpperCase()}</Text>
          {s.rows.map((r: any, i: number) => (
            <Text key={i} color={c[TONE[r.tone]] ?? c.muted} wrap="truncate">
              {r.text}
            </Text>
          ))}
        </Box>
      ))}
    </Box>
  )
}

async function band($: EngineInterface, e: any) {
  const { Box, Text } = $.ui.resolve(e)
  const m = await snapshot($)
  return (
    <Box flexDirection="column">
      {model.toLines(m).map((l: string, i: number) => (
        <Text key={i} wrap="truncate">
          {l}
        </Text>
      ))}
    </Box>
  )
}

// ---------------------------------------------------------------- hooks

// A plugin may hook session.start once, so the plugin's own register.tsx owns that hook and calls this.
// Never throws: a failure here must not break the session.
export async function startEngine($: EngineInterface) {
  try {
    const me = $.plugin.name
    const taken = (await $.command.list()).find(c => c.name === 'farm-settings' && c.plugin && c.plugin !== me)
    if (taken) {
      isActive = false // the other plugin's copy already runs the engine
      return
    }
    isActive = true
    await refresh($) // re-read at every session start
    await $.command.register({ name: 'farm-settings', description: 'Farm UI settings: theme, layout, default IDE' })
    void show($)
  } catch {
    // the farm UI is optional: the session goes on without it
  }
}

async function answer($: EngineInterface, args: string) {
  const r = await settingsCommand($, args)
  if (r.ok) void show($).catch(() => undefined)
  return { text: r.text }
}

export const register: Register = on => {
  on('command.run', { command: 'farm-settings' }, async ($, e: any, next) => {
    if (!isActive) return next(e)
    return answer($, String(e.args ?? ''))
  }).catch(($, e, next) => (next.called ? next(e) : { text: 'farm-settings failed; the farm UI is unchanged' }))
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    if (!isActive) return next(e)
    return render($, e).catch(() => next(e))
  })
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (!isActive || cfg.layout === 'panel' || (e as any).props?.hasSurvey) return next(e)
    return band($, e).catch(() => next(e))
  })
}
