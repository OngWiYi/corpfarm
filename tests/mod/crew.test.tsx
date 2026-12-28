// Needs $.session.info, which older Claude Code versions lack: scripts/test-mod.mjs leaves this file out there.
import { expect, mock, test } from 'claude-code/testing'

const NAME = 'corpfarm'
const PANE = {
  plugin: NAME, component: 'Pane', requestId: NAME,
  props: { title: 'Session pulse', isFocused: false, bodyColumns: 46, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const
const RUN = { note: 'goals/a.md', kind: 'goal', title: 'Fix login', state: 'review', result: 'pass', why: '', look: ['the login page'], pending: 0, at: 1000, end: 61000 }

const words = async (ui: any) => (await ui.findAll({ type: 'Text' })).map((n: any) => n.text).join(' | ')

test('the levels tell the truth: done, failed, killed and still working, with real times', async ($: any, on: any) => {
  const MIN = 60000
  const NOW = 100 * MIN
  const line = (o: object) => JSON.stringify(o)
  const journal = [
    line({ type: 'started', agentId: 'a', label: 'micromanager ui' }), line({ type: 'result', agentId: 'a', result: { waves: [] } }),
    line({ type: 'started', agentId: 'b', label: 'gate t1' }), line({ type: 'result', agentId: 'b', result: { exit: 1 } }),
    line({ type: 'started', agentId: 'c', label: 'qa t2' }), line({ type: 'started', agentId: 'd', label: 'dev t3' }),
  ].join('\n')
  // [started, last sign of life] per helper; c went silent 20 minutes ago
  const life: Record<string, [number, number]> = { a: [NOW - 40 * MIN, NOW - 38 * MIN], b: [NOW - 30 * MIN, NOW - 29 * MIN], c: [NOW - 25 * MIN, NOW - 20 * MIN], d: [NOW - 3 * MIN, NOW - 1000] }
  const clock = mock.clock(on, { now: NOW })
  mock.env(on, { HOME: '/home/u', PATH: '' })
  on('session.info', () => ({ value: { transcriptPath: '/p/s.jsonl' } }))
  on('session.start', () => ({ cwd: '/repo' }))
  on('command.register', () => ({ value: undefined }))
  on('fs.exists', () => ({ value: false }))
  on('fs.list', () => ({ value: [] }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.panes', () => ({ value: [] }))
  on('ui.status', () => ({ value: undefined }))
  on('session.surfaces', () => ({ value: [] }))
  on('session.cwd', () => ({ value: '/repo' }))
  on('session.root', () => ({ value: '/repo' }))
  on('session.id', () => ({ value: 's' }))
  on('session.usage', () => ({ value: { context: { percent: 1, tokens: 1, window: 2 } } }))
  on('store.keys', () => ({ value: [] }))
  on('agent.list', () => ({ value: [] }))
  on('agent.spawn', () => ({ value: { id: 'x' } }))
  on('fs.read', (_: any, e: any) => {
    if (e.path.endsWith('journal.jsonl')) return { value: journal }
    if (e.path.endsWith('run.json')) return { value: line({ ...RUN, state: 'running', at: NOW - 45 * MIN }) }
    throw new Error('ENOENT')
  })
  on('fs.stat', (_: any, e: any) => {
    const m = /agent-(\w)\.(meta\.json|jsonl)$/.exec(e.path)
    if (!m) throw new Error('ENOENT')
    return { value: { kind: 'file', size: 1, mtimeMs: life[m[1]!]![m[2] === 'jsonl' ? 1 : 0], isLink: false } }
  })
  on('state.get', (_: any, e: any, next: any) => (e.key === 'runs' ? { value: { value: ['wf_1'], version: 1 } } : next(e)))
  await $.session.start({ cwd: '/repo', source: 'startup' })
  await clock.advance(2000)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const text = await words(ui)
  for (const w of ['micromanager ui | 2:00', 'gate t1 | failed 1:00', 'qa t2 | stopped 5:00', 'dev t3 | 3:0', '1 working, 1 done, 1 failed']) expect(text).toContain(w)
  await ui.unmount()
})
