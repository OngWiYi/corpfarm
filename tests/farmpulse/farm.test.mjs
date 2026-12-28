import test from 'node:test'
import assert from 'node:assert/strict'
import { theme, THEMES, FARM_UNSET, farmSections, farmBand, farmLines } from '../../plugins/farmpulse/hooks/ui-kit/index.mjs'

const workers = [
  { id: '1', role: 'dev', task: 'old', state: 'done', at: 1, end: 2 },
  { id: '2', role: 'dev', task: 'build it', state: 'run', at: 3 },
  { id: '3', role: 'qa', task: 'test it', state: 'fail', at: 4, end: 5 },
]
const plan = {
  title: 'Ship',
  steps: [
    { title: 'a', owner: 'dev', state: 'passed', gate: { passed: true } },
    { title: 'b', owner: 'qa', state: 'failed', gate: { passed: false } },
    { title: 'c', owner: 'ui', state: 'pending' },
  ],
}

test('a plugin that never published is not shown', () => {
  const t = theme('modern')
  assert.deepEqual(farmSections(FARM_UNSET, FARM_UNSET, t), [])
  assert.deepEqual(farmBand(FARM_UNSET, FARM_UNSET, t), [])
  assert.deepEqual(farmLines(FARM_UNSET, FARM_UNSET, t), [])
  assert.deepEqual(farmSections(FARM_UNSET, plan, t).map((s) => s.id), ['manifestfarm'])
})

test('dreamfarm: the latest worker per role, state as tone', () => {
  const [s] = farmSections(workers, FARM_UNSET, theme('clean'))
  assert.equal(s.id, 'dreamfarm')
  assert.equal(s.rows.length, 2)
  assert.deepEqual(s.rows.map((r) => r.tone), ['warn', 'bad'])
  assert.match(s.rows[0].text, /dev build it/)
  assert.deepEqual(farmSections([], FARM_UNSET, theme('clean'))[0].rows.map((r) => r.text), ['. idle'])
})

test('manifestfarm: title, then a step row and an owner/gate row per step', () => {
  const [s] = farmSections(FARM_UNSET, plan, theme('clean'))
  assert.equal(s.rows.length, 1 + 3 * 2)
  assert.equal(s.rows[0].tone, 'accent')
  assert.deepEqual(s.rows.filter((_, i) => i > 0 && i % 2 === 0).map((r) => r.text), ['  @dev # pass', '  @qa # fail', '  @ui'])
  assert.deepEqual(farmSections(FARM_UNSET, null, theme('clean'))[0].rows.map((r) => r.text), ['. no plan yet'])
})

test('the band keeps one short line per plugin', () => {
  const b = farmBand(workers, plan, theme('clean'))
  assert.deepEqual(b.map((x) => x.id), ['dreamfarm', 'manifestfarm'])
  assert.equal(b[0].tone, 'bad')
  assert.match(b[0].text, /1 running · 0 done · 1 failed/)
  assert.match(b[1].text, /1\/3 steps/)
  assert.equal(b[1].tone, 'bad')
})

test('every theme styles the farm rows', () => {
  for (const name of THEMES) {
    const t = theme(name)
    for (const s of farmSections(workers, plan, t, 30)) for (const r of s.rows) assert.ok(r.text.length <= 30 && r.tone in t, `${name}: ${r.text}`)
  }
})
