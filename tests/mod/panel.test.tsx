import { expect, test } from 'claude-code/testing'

const NAME = 'corpfarm'
const PANE = {
  plugin: NAME, component: 'Pane', requestId: NAME,
  props: { title: 'Session pulse', isFocused: false, bodyColumns: 46, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const
const RUN = { note: 'goals/a.md', kind: 'goal', title: 'Fix login', state: 'review', result: 'pass', why: '', look: ['the login page'], pending: 0, at: 1000, end: 61000 }

// Every key of $.state answers with what the test seeds, so a drawing can be checked without a session.
const seed = (on: any, values: Record<string, unknown>) => {
  on('state.get', (_: any, e: any, next: any) => (e.key in values ? { value: { value: values[e.key], version: 1 } } : next(e)))
  on('clock.now', () => ({ value: 70000 }))
  on('session.usage', () => ({ value: { context: { percent: 38, tokens: 76000, window: 200000 }, cost: { usd: 1.5 }, rateLimits: [{ kind: 'five_hour', percentUsed: 90 }] } }))
}
const words = async (ui: any) => (await ui.findAll({ type: 'Text' })).map((n: any) => n.text).join(' | ')

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: a finished run stays, with its result, what to look at and one button`, async ($: any, on: any) => {
    seed(on, { run: RUN, workers: [], plan: null })
    const ui = await $.ui.mount({ ...PANE, surface })
    const text = await words(ui)
    for (const w of ['Session pulse', 'Fix login', 'READY', 'All checks passed.', 'the login page', 'Context', '62%', '10%', 'running low', '$1.50']) expect(text).toContain(w)
    expect(await ui.find({ key: 'farm-accept' })).toBeDefined()
    await ui.unmount()
  })

  test(`${surface}: no farm at work, no farm on the panel`, async ($: any, on: any) => {
    seed(on, { run: null, workers: [], plan: { title: 'Ship', steps: [] } })
    const ui = await $.ui.mount({ ...PANE, surface })
    const text = await words(ui)
    expect(text).toContain('This session')
    for (const w of ['Ship', 'idle', 'READY']) expect(text.includes(w)).toBe(false)
    await ui.unmount()
  })
}

test('the button speaks for the user', async ($: any, on: any) => {
  const said: string[] = []
  seed(on, { run: { ...RUN, pending: 2 }, workers: [], plan: null })
  on('prompt.submit', (_: any, e: any) => { said.push(e.text); return { text: e.text } })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'farm-go' })
  expect(said.join()).toContain('Go ahead')
  await ui.unmount()
})

for (const theme of ['night', 'modern', 'playful', 'clean', 'neon']) {
  test(`${theme} draws the farm too`, async ($: any, on: any) => {
    seed(on, { run: RUN, workers: [], plan: null, config: { theme, layout: 'both', ide: 'auto', showChangedRepos: true, pipelineUrl: '' } })
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    expect(await words(ui)).toContain('Fix login')
    await ui.unmount()
  })
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: the row above the prompt is one line, context and money only`, async ($: any, on: any) => {
    const BAND = { plugin: NAME, component: 'AbovePrompt', surface, props: { hasSurvey: false, isWorking: false, isCollapsed: false } }
    on('ui.render', ($: any, e: any) => { const { Text } = $.ui.resolve(e); return <Text>beneath</Text> })
    seed(on, { run: RUN, workers: [], plan: null })
    const ui = await $.ui.mount(BAND)
    const text = await words(ui)
    expect(text).toContain('beneath')
    expect(text.replace(/ \| beneath|beneath \| /, '').trim()).toBe('62% context left · $1.50 spent')
    expect((await ui.findAll({ type: 'Button' })).length).toBe(0)
    await ui.unmount()
  })
}

test('the row above the prompt follows the figures as they move', async ($: any, on: any) => {
  let usage: any = { context: { tokens: 0, window: 200000 }, rateLimits: [] }
  on('clock.now', () => ({ value: 70000 }))
  on('session.usage', () => ({ value: usage }))
  on('session.measure', (_: any, e: any) => ({ changed: e.changed }))
  const ui = await $.ui.mount({ plugin: NAME, component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, isWorking: false, isCollapsed: false } })
  expect(await words(ui)).toContain('context shows after the first reply') // never an empty row
  usage = { context: { percent: 38, tokens: 76000, window: 200000 }, cost: { usd: 1.5 }, rateLimits: [] }
  await $.session.measure({ ...usage, changed: ['context', 'cost'] })
  expect(await words(ui)).toContain('62% context left · $1.50 spent')
  await ui.unmount()
})
