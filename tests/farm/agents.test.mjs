import test from 'node:test'
import assert from 'node:assert/strict'
import { goal, project, workflow } from './kit.mjs'

const task = (id, file) => ({ id, role: 'dev', size: 'small', prompt: 'x', files: [file], gate: 'true' })
const split = (...ids) => ({ vision: 'v', result: 'r', checks: ['`true`', '`test 1 = 1` (covers x)', 'eyes: look'], goals: ids.map((id, i) => ({ id, goal: id, checks: [['true', '`test 1 = 1`'][i]] })), waves: [] })

test('a small build starts 2 agents, a round of changes 3', async () => {
  const p = project({ 'goals/a.md': goal('A') })
  try {
    assert.equal((await workflow(p, p.farm(['go']))).calls.length, 2)
    p.farm(['done', 'pass']); p.farm(['feedback'], 'x')
    assert.equal((await workflow(p, p.farm(['accept'], 'X.'))).calls.length, 3)
  } finally { p.end() }
})

test('a large build never starts more than 25 agents', async () => {
  const p = project({ 'goals/a.md': goal('A', { mode: 'farm' }) })
  try {
    const many = { waves: [Array.from({ length: 40 }, (_, i) => task(`t${i}`, `f${i}/x`))] }
    const { result, calls } = await workflow(p, p.farm(['go']), (type) =>
      type === 'megalord' ? { ...split('a', 'b') } : type === 'backstabber' ? { faults: [] } : type === 'micromanager' ? many : undefined)
    assert.ok(calls.length <= 25, `${calls.length}`)
    assert.ok(!result.pass)
  } finally { p.end() }
})

test('a split that drops part of the goal never replaces a better one, and never gets built', async () => {
  const p = project({ 'goals/a.md': goal('A', { mode: 'farm' }) })
  const args = { goal: 'goals/a.md', noMarry: true, noReport: true }
  try {
    // Round one covers everything but draws a quibble; round two drops a goal.
    let n = 0
    const good = await workflow(p, { workflow: 'x:farm', args }, (type, prompt) =>
      type === 'megalord' ? (/Run each command/.test(prompt) ? { pass: true, failing: [] } : n++ ? split('a') : split('a', 'b'))
        : type === 'backstabber' ? { faults: [{ target: 'megalord', quote: 'eyes: look' }] }
          : type === 'micromanager' ? { waves: [[task(/goal b/.test(prompt) ? 'b1' : 'a1', /goal b/.test(prompt) ? 'b/x' : 'a/x')]] } : undefined)
    assert.deepEqual(good.result.results.map((r) => r.id).sort(), ['a1', 'b1'])
    const bad = await workflow(p, { workflow: 'x:farm', args }, (type) => (type === 'megalord' ? split('a') : { faults: [] }))
    assert.match(bad.result.stopped, /no goal covers/)
    assert.ok(!bad.calls.some((c) => c.type === 'dev'))
  } finally { p.end() }
})
