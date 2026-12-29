import { expect, mock, test } from 'claude-code/testing'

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
    for (const w of ['Session pulse', 'Fix login', 'READY', 'All checks passed.', 'the login page', 'Chat memory', '62%', '10%', 'running low', '$1.50']) expect(text).toContain(w)
    expect(await ui.find({ key: 'farm-accept' })).toBeDefined()
    await ui.unmount()
  })

  test(`${surface}: no farm at work, the farm shows as resting`, async ($: any, on: any) => {
    seed(on, { run: null, workers: [], plan: { title: 'Ship', steps: [] } })
    const ui = await $.ui.mount({ ...PANE, surface })
    const text = await words(ui)
    for (const w of ['This chat', 'The farm', 'resting', 'the field is quiet', 'toxic-queen', 'megalord']) expect(text).toContain(w)
    for (const w of ['Ship', 'READY']) expect(text.includes(w)).toBe(false)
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

for (const theme of ['modern', 'clean']) {
  test(`${theme} is plain: the farm and its levels, no emoji`, async ($: any, on: any) => {
    seed(on, { run: null, workers: [], plan: null, config: { theme, layout: 'both', ide: 'auto', showChangedRepos: true, pipelineUrl: '' } })
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const text = await words(ui)
    for (const w of ['The farm', 'megalord', 'gate']) expect(text).toContain(w)
    expect(/\p{Extended_Pictographic}/u.test(text)).toBe(false)
    await ui.unmount()
  })
}

for (const theme of ['night', 'modern', 'playful', 'clean', 'neon']) {
  test(`${theme} draws the farm too`, async ($: any, on: any) => {
    seed(on, { run: RUN, workers: [], plan: null, config: { theme, layout: 'both', ide: 'auto', showChangedRepos: true, pipelineUrl: '' } })
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const text = await words(ui)
    for (const w of ['Fix login', 'Chat memory', '62%']) expect(text).toContain(w)
    expect(await ui.find({ key: 'theme-flip' })).toBeUndefined()
    await ui.unmount()
  })

  test(`${theme}: the row above the prompt has chat memory and money`, async ($: any, on: any) => {
    seed(on, { run: null, workers: [], plan: null, config: { theme, layout: 'both', ide: 'auto', showChangedRepos: true, pipelineUrl: '' } })
    const ui = await $.ui.mount({ plugin: NAME, component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, isWorking: false, isCollapsed: false, bodyColumns: 80 } })
    const text = await words(ui)
    for (const w of ['62%', '$1.50']) expect(text).toContain(w)
    expect((await ui.findAll({ type: 'Button' })).length).toBe(0)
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
    expect(text.replace(/ \| beneath|beneath \| /, '').trim()).toMatch(/^CHAT MEMORY \|( ■+□+ \|)? 62% left \|  \$1\.50 spent$/)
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
  expect(await words(ui)).toContain('shows after the first reply') // never an empty row
  usage = { context: { percent: 38, tokens: 76000, window: 200000 }, cost: { usd: 1.5 }, rateLimits: [] }
  await $.session.measure({ ...usage, changed: ['context', 'cost'] })
  expect(await words(ui)).toContain('62% left')
  await ui.unmount()
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: every bar says what it is, and changed files are named`, async ($: any, on: any) => {
    const repo = { name: 'shop', root: '/w/shop', last: 'a.ts', created: ['new.ts'], modified: ['a.ts', 'b.ts', 'c.ts', 'd.ts', 'e.ts', 'f.ts'], deleted: [] }
    seed(on, { run: null, workers: [], plan: null, session: [repo], round: [repo] })
    const ui = await $.ui.mount({ ...PANE, surface })
    const text = await words(ui)
    for (const w of ['Chat memory', 'room left before this chat is full', '5-hour limit', 'how much Claude you can still use', 'Files Claude changed', 'new: new.ts', 'edited: a.ts', 'and 1 more']) expect(text).toContain(w)
    await ui.unmount()
  })

  test(`${surface}: before the first reply the panel says why there are no numbers`, async ($: any, on: any) => {
    on('clock.now', () => ({ value: 70000 }))
    on('session.usage', () => ({ value: { context: { window: 200000 }, rateLimits: [] } }))
    const ui = await $.ui.mount({ ...PANE, surface })
    const text = await words(ui)
    for (const w of ['Chat memory', 'shows after the first reply', 'None yet.']) expect(text).toContain(w)
    await ui.unmount()
  })
}

const withLimits = (on: any, rateLimits: unknown[]) => {
  on('clock.now', () => ({ value: Date.parse('2027-01-10T00:00:00Z') }))
  on('session.usage', () => ({ value: { context: { percent: 38, tokens: 76000, window: 200000 }, cost: { usd: 1.5 }, rateLimits } }))
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: an organization's spend limit gets its own bar`, async ($: any, on: any) => {
    withLimits(on, [{ kind: 'spend_limit', percentUsed: 45, resetsAt: '2027-02-01T00:00:00Z' }])
    const ui = await $.ui.mount({ ...PANE, surface })
    const text = await words(ui)
    for (const w of ['Organization limit', '55% left', 'what you can still spend, resets in 22d 0h']) expect(text).toContain(w)
    expect(text).not.toContain('does not share')
    await ui.unmount()
  })

  test(`${surface}: no limit from Claude Code means a reason, not a bar`, async ($: any, on: any) => {
    withLimits(on, [])
    const ui = await $.ui.mount({ ...PANE, surface })
    const text = await words(ui)
    for (const w of ['Organization limit', 'does not share it with plugins']) expect(text).toContain(w)
    expect((text.match(/% left/g) ?? []).length).toBe(1)
    await ui.unmount()
  })
}

test('the row above the prompt says so when chat memory runs low, and stays short when narrow', async ($: any, on: any) => {
  on('clock.now', () => ({ value: 70000 }))
  on('session.usage', () => ({ value: { context: { percent: 88, tokens: 176000, window: 200000 }, cost: { usd: 9 }, rateLimits: [] } }))
  const ui = await $.ui.mount({ plugin: NAME, component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, isWorking: false, isCollapsed: false, bodyColumns: 40 } })
  const text = await words(ui)
  expect(text).toContain('12% left, running low')
  expect(text).toContain('$9.00 spent')
  expect(text).not.toContain('CHAT MEMORY')
  await ui.unmount()
})

const BUDGET = { theme: 'sakura', layout: 'both', ide: 'auto', showChangedRepos: true, pipelineUrl: '', monthlyBudget: 100 }
for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: a monthly budget counts what this computer spent`, async ($: any, on: any) => {
    const now = new Date(2027, 0, 10, 12).getTime()
    const usage = { startedAt: now, context: { percent: 38, tokens: 76000, window: 200000 }, cost: { usd: 5 }, rateLimits: [] }
    on('state.get', (_: any, e: any, next: any) => (e.key === 'config' ? { value: { value: BUDGET, version: 1 } } : next(e)))
    on('clock.now', () => ({ value: now }))
    on('session.id', () => ({ value: 'chat-1' }))
    mock.store(on, { spend: { month: '2027-01', total: 20, seen: [] } })
    on('session.usage', () => ({ value: usage }))
    on('session.measure', (_: any, e: any) => ({ changed: e.changed }))
    const ui = await $.ui.mount({ ...PANE, surface })
    await $.session.measure({ ...usage, changed: ['cost'] })
    await $.session.measure({ ...usage, changed: ['cost'] }) // the same cost twice counts once
    const text = await words(ui)
    for (const w of ['Monthly budget', '75% left', 'about $25.00 of $100 spent on this computer']) expect(text).toContain(w)
    expect(await ui.find({ key: 'set-spent' })).toBeDefined()
    expect(text).not.toContain('does not share')
    await ui.unmount()
  })
}
