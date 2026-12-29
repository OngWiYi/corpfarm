import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
const NAME = readdirSync(new URL('../../plugins', import.meta.url)).find((d) => !d.startsWith('.'))
const { activeFarm, farmLines, theme, THEMES, iconSvg, ICON_NAMES, mascotSvg, meterSvg, checkerSvg } = await import(`../../plugins/${NAME}/hooks/ui-kit/index.mjs`)

const now = 1_000_000
const w = (role, task, state, at = now - 60_000) => ({ id: `${role}${task}${at}`, role, task, state, at, end: state === 'run' ? undefined : at + 1000, run: 'wf' })
const goal = { kind: 'goal', title: 'Fix login', state: 'running', at: now - 60_000 }
const plan = { title: 'Ship', steps: [
  { title: 'a', owner: 'dev', state: 'passed' }, { title: 'b', owner: 'qa', state: 'failed' }, { title: 'c', owner: 'ui', state: 'pending' }] }

test('no farm at work: nothing is shown', () => {
  for (const v of [activeFarm({ now }), activeFarm({ plan, now }), activeFarm({ workers: [w('dev', 't', 'done')], now }),
    activeFarm({ workers: [{ ...w('dev', 't', 'run'), run: undefined }, w('Explore', 'x', 'run')], now }), // ordinary subagents, another workflow
    activeFarm({ run: { ...goal, at: now - 3_600_000 }, now })]) { // a run whose chat was closed
    assert.equal(v, null)
    assert.deepEqual(farmLines(v, theme('sakura')), [])
  }
})

test('only the farm at work is named, never the other one', () => {
  const g = activeFarm({ run: goal, workers: [w('dev', 't1', 'run')], plan, now })
  assert.deepEqual([g.kind, g.title], ['goal', 'Fix login'])
  assert.ok(!farmLines(g, theme('clean')).join().includes('Ship'))
  const p = activeFarm({ run: { ...goal, kind: 'plan', title: 'Ship' }, workers: [w('dev', 'step 1', 'run')], plan, now })
  assert.deepEqual([p.kind, p.done, p.total], ['plan', 1, 3])
  assert.match(p.rows[1].text, /failed its gate/)
})

test('a goal shows progress, what failed and what is needed; a retry clears the failure', () => {
  const failed = [w('dev', 't1', 'done'), w('gate', 't1', 'fail', now - 50_000)]
  const v = activeFarm({ run: goal, workers: [...failed, w('dev', 't2', 'run')], now })
  assert.deepEqual([v.done, v.total, v.tone, v.time], [2, 3, 'bad', '1:00'])
  assert.deepEqual(v.rows.map((r) => r.text), ['gate t1 failed'])
  assert.match(farmLines(v, theme('sakura'))[1], /1 working, 1 done, 1 failed/)
  assert.match(v.ask, /Nothing needed/)
  assert.equal(activeFarm({ run: goal, workers: [...failed, w('gate', 't1', 'run', now)], now }).tone, 'warn')
})

test('the levels say who works on what, who failed, who rests, and nothing from an earlier run', () => {
  const v = activeFarm({ run: goal, now, extras: ['music'], workers: [w('qa', 'old', 'done', now - 900_000), w('megalord', '', 'done'), w('dev', 't1', 'done'), w('dev', 't2', 'run'), w('dev', 't3', 'run'), w('gate', 't1', 'fail'), w('strike', '', 'done')] })
  assert.deepEqual(v.levels.map((l) => l.name), ['Dream', 'Level 1, the result', 'Level 2, the control', 'Level 3, the field'])
  assert.deepEqual(v.levels[0].resting, ['toxic-queen'])
  assert.deepEqual(v.levels[1].resting, ['marry'])
  assert.deepEqual(v.levels[2].resting, ['micromanager', 'backstabber'])
  assert.deepEqual(v.levels[3].seats.map((s) => [s.name, s.task, s.state, s.count]), [['dev', 't3', 'run', 2], ['gate', 't1', 'fail', 1]])
  assert.deepEqual(v.levels[3].resting, ['qa', 'ui', 'music', 'security'])
  assert.equal(v.levels[3].seats[0].time, '1:00')
  assert.match(farmLines(v, theme('sakura')).join('\n'), /dev x2 t3 1:00/)
  assert.ok(activeFarm({ run: { ...goal, state: 'review', result: 'pass', end: now }, now }).levels.length === 0)
})

test('a killed helper is stopped: not working, not done', () => {
  const v = activeFarm({ run: goal, now, workers: [w('dev', 't1', 'stop'), w('qa', 't2', 'run')] })
  assert.deepEqual([v.done, v.total], [0, 1])
})

test('workers of an earlier run are left out', () => {
  assert.equal(activeFarm({ run: goal, workers: [w('dev', 'old', 'done', now - 900_000), w('dev', 't', 'run')], now }).total, 1)
})

test('the result stays until it is accepted, and says what to do', () => {
  const run = { ...goal, state: 'review', result: 'pass', look: ['the page', 'the form'], end: now, at: now - 90_000 }
  const v = activeFarm({ run, now: now + 9e8 })
  assert.equal(v.badge, 'ready')
  assert.ok(v.rows.some((r) => r.text === 'Look at: the form'))
  assert.equal(v.actions[0].label, 'Accept')
  assert.equal(activeFarm({ run: { ...run, pending: 2 }, now }).actions[0].label, 'Build changes')
  assert.match(activeFarm({ run: { ...run, result: 'fail', why: 'npm test' }, now }).rows[0].text, /Failed: npm test/)
})

test('other work during a review shows under its own name, then the result is back', () => {
  const run = { ...goal, state: 'review', result: 'pass', look: [], end: now - 30_000 }
  const late = w('micromanager', 'x', 'run', now - 5000)
  assert.equal(activeFarm({ run, workers: [w('dev', 't', 'done'), late], now }).title, 'Trying a plan')
  assert.equal(activeFarm({ run, workers: [{ ...late, state: 'done', end: now }], now }).title, 'Fix login')
})

test('a megaloop turn shows only while its players are at work', () => {
  const loop = { on: true, turns: 3, since: now - 90_000 }
  const player = { ...w('farm-consumer', 'explorer', 'run'), run: undefined }
  const v = activeFarm({ loop, workers: [player], now })
  assert.deepEqual([v.kind, v.title, v.stages[0].state], ['loop', 'Megaloop, turn 3', 'running'])
  const two = activeFarm({ loop, workers: [player, { ...player, task: 'fighter', state: 'done', end: now }], now }).levels[0]
  assert.deepEqual([two.name, two.seats.map((s) => [s.name, s.task, s.state])], ['Players', [['player 1', 'explorer', 'run'], ['player 2', 'fighter', 'done']]])
  assert.equal(activeFarm({ loop, workers: [player, w('dev', 't', 'run')], run: goal, now }).kind, 'goal')
  assert.equal(activeFarm({ loop, workers: [{ ...player, state: 'done', end: now - 500_000 }], now }), null)
  assert.equal(activeFarm({ loop, workers: [], now }), null)
})

test('PotatoCabbage themes carry the tokens and no emoji; text is readable on its ground', () => {
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0)
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
  assert.deepEqual(THEMES.slice(0, 2), ['sakura', 'night'])
  for (const name of ['sakura', 'night']) {
    const t = theme(name), d = t.design
    assert.ok(!/\p{Extended_Pictographic}/u.test([...Object.values(t.icons), ...Object.values(t.words)].join('').replace(/[▶♥✓]/g, '')))
    for (const [fg, bg] of [[d.ink, d.bg], [d.ink, d.surface], [d.ink, d.tint], [d.inkMuted, d.surface], [d.inkMuted, d.bg], [d.cyan, d.surface], [d.danger, d.surface], [d.surface, d.danger], [d.onBright, d.pink], [d.onBright, d.cabbage], [d.onPurple, d.purple]]) assert.ok(ratio(fg, bg) >= 4.5, `${name} ${fg} on ${bg}: ${ratio(fg, bg).toFixed(2)}`)
  }
  assert.equal(theme('sakura').design.pink, '#ff5fa8')
})

test('the pixel art is crisp SVG with nothing foreign in it', () => {
  for (const s of [...ICON_NAMES.map((n) => iconSvg(n, '#3b1d4a')), mascotSvg(), meterSvg(55, { ink: '#000000', on: '#111111', off: '#222222' }), checkerSvg('#ff5fa8', '#fff4fb')]) {
    assert.match(s, /^<svg [^>]*crispEdges/)
    assert.ok(!/undefined|NaN|href|script/.test(s))
  }
})
