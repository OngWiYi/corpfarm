const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..', '..', 'plugins', 'dreamfarm')
const read = p => fs.readFileSync(path.join(root, p), 'utf8')
const skill = read('skills/megafarm/SKILL.md')
const farm = read('workflows/farm.js')
const human = skill.slice(skill.indexOf('## Human check'))

test('human check collects feedback instead of fixing it', () => {
  assert.match(human, /collected, not fixed on the spot/)
  assert.match(human, /## Feedback/)
  assert.match(human, /no skill needed/)
  assert.doesNotMatch(human, /fix it yourself/)
})

test('only change-bearing messages are appended; no-change debates are not', () => {
  assert.match(human, /asks for a change/)
  assert.match(human, /debate that ends with the result unchanged: add nothing/)
})

test('megafarm restates, loops until accepted, builds nothing first', () => {
  assert.match(skill, /restate/)
  assert.match(skill, /restate again; repeat until I accept/)
  assert.match(skill, /Build nothing before I accept/)
})

test('re-run uses new agents of every role and edits prior files', () => {
  assert.match(skill, /micromanager, dev, qa, ui, security/)
  assert.match(skill, /never continue or message an earlier one/)
  assert.match(skill, /edit the files the first run left/)
  assert.match(skill, /gates of this last round/)
})

test('no limit on review rounds', () => {
  assert.match(human, /no limit/)
})

test('farm.js carries the re-run instruction to every agent that builds or files', () => {
  assert.match(farm, /const RERUN = A\.rerun/)
  assert.match(farm, /never rebuild them/)
  // dev (flat), megalord, micromanager (plan + arena), task workers, marry
  assert.ok((farm.match(/\$\{RERUN\}/g) || []).length >= 5)
  assert.match(farm, /type: 'marry'/)
  assert.match(farm, /overturned/)
})

test('re-run never resumes an earlier agent', () => {
  assert.doesNotMatch(farm, /SendMessage/)
})

test('farm.js parses', () => {
  const AsyncFn = Object.getPrototypeOf(async function () {}).constructor
  new AsyncFn('args', 'agent', 'parallel', 'phase', 'log', farm.replace(/^export const meta/m, 'const meta'))
})
