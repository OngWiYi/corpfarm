import { atom, read } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

// The shared farm UI engine. It owns the one pane; plugins only publish state.
//   dreamfarm     -> atom { plugin: 'dreamfarm', key: 'workers' }  (Worker[]: id, role, task, state run|done|fail|stop)
//   manifestfarm  -> atom { plugin: 'manifestfarm', key: 'plan' }  ({ title, steps: [{ title, owner, state, gate?: { passed } }] })
// A plugin counts as installed when its state is published or the engine lists it as installed.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const config = require('./lib/config.js')
const settings = require('./lib/settings.js')
const model = require('./lib/model.js')

const PANE = 'farm-ui'
// 'unset' tells a plugin that never published apart from one that published null (no plan yet).
const UNSET = 'unset'
const workers = atom({ plugin: 'dreamfarm', key: 'workers' } as any, UNSET as any)
const plan = atom({ plugin: 'manifestfarm', key: 'plan' } as any, UNSET as any)
// Both plugins ship a copy of this engine. The first to start registers /farm-settings and owns the pane; a later copy does nothing.
let isActive = false
let cfg = config.load()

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

// A plugin may hook session.start once, so the plugin's own register.tsx owns that hook and calls this.
export async function startEngine($: EngineInterface) {
  const me = $.plugin.name
  const taken = (await $.command.list()).find(c => c.name === 'farm-settings' && c.plugin && c.plugin !== me)
  if (taken) {
    isActive = false // the other plugin's copy already runs the engine
    return
  }
  isActive = true
  cfg = config.load() // re-read at every session start
  await $.command.register({ name: 'farm-settings', description: 'Farm UI settings: theme, layout, default IDE' })
  void show($)
}

export const register: Register = on => {
  on('command.run', { command: 'farm-settings' }, async ($, e: any, next) => {
    if (!isActive) return next(e)
    const r = settings.run(String(e.args ?? ''))
    cfg = config.load() // and whenever the command runs
    if (r.ok) void show($)
    return { text: r.text }
  })
  on('ui.render', { component: 'Pane', requestId: PANE }, ($, e, next) => (isActive ? render($, e) : next(e)))
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (!isActive || cfg.layout === 'panel' || (e as any).props?.hasSurvey) return next(e)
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
  })
}
