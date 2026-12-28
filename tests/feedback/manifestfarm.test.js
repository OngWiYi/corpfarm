import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../plugins/manifestfarm')
const PLAN_PY = path.join(ROOT, 'scripts/plan.py')
const WORKFLOW = readFileSync(path.join(ROOT, 'workflows/cultivate.js'), 'utf8')
const SKILL = readFileSync(path.join(ROOT, 'skills/cultivate/SKILL.md'), 'utf8')
const MARRY = readFileSync(path.join(ROOT, 'agents/marry.md'), 'utf8')

const PY = ['python3', 'python', 'py'].find(c => spawnSync(c, ['-c', 'import sys; sys.exit(0 if sys.version_info[0] == 3 else 1)']).status === 0)
const hex = s => Buffer.from(s, 'utf8').toString('hex')

const PLAN = `---
title: "Demo"
status: built
---

## Steps
### 1. Make a
- owner: dev
- gate: \`true\`
Make a.

### 2. Test a
- owner: qa
- gate: \`true\`
Test a.

## Outcome
a exists
- eyes: open a
`

function sandbox() {
  const dir = mkdtempSync(path.join(tmpdir(), 'mf-fb-'))
  mkdirSync(path.join(dir, 'plans'))
  const plan = 'plans/demo.md'
  writeFileSync(path.join(dir, plan), PLAN)
  const py = (...a) => spawnSync(PY, ['-I', PLAN_PY, ...a], { cwd: dir, encoding: 'utf8' })
  const read = () => readFileSync(path.join(dir, plan), 'utf8').replace(/\r\n/g, '\n')
  return { dir, plan, py, read, done: () => rmSync(dir, { recursive: true, force: true }) }
}

// Runs cultivate.js with fake agents. Gate agents really run their command; others are recorded.
async function runWorkflow(sb, args) {
  const calls = []
  let id = 0
  const agent = async (prompt, o) => {
    const type = o.agentType.replace('manifestfarm:', '')
    calls.push({ id: ++id, type, prompt })
    if (type === 'gate') {
      const cmd = prompt.split('Command: ')[1].replace(/python3 -I/g, `${PY} -I`)
      const r = spawnSync('bash', ['-c', cmd], { cwd: sb.dir, encoding: 'utf8' })
      return { exit: r.status, out: r.stdout + r.stderr }
    }
    if (type === 'marry') return { changed: 'NONE' }
    if (type === 'krisj') return { gaps: [] }
    return { status: 'done', note: 'ok' }
  }
  const body = WORKFLOW.replace(/export const meta = \{[\s\S]*?\r?\n\}\r?\n/, '')
  const fn = new (Object.getPrototypeOf(async function () {}).constructor)('args', 'agent', 'parallel', 'phase', 'log', 'unescape', body)
  const result = await fn({ root: ROOT.replace(/\\/g, '/'), plan: sb.plan, ...args }, agent, fs => Promise.all(fs.map(f => f())), () => {}, () => {}, unescape)
  return { result, calls }
}

test('plan.py feedback appends in order, sets built back to ready, keeps no-change debates out', () => {
  const sb = sandbox()
  try {
    for (const m of ['make the header blue', 'rename a to b', 'umlaut: größer']) assert.equal(sb.py('feedback', sb.plan, hex(m)).status, 0)
    const t = sb.read()
    assert.match(t, /^status: ready$/m)
    const items = t.split('## Feedback')[1].trim().split('\n')
    assert.deepEqual(items, ['- make the header blue', '- rename a to b', '- umlaut: größer'])
    assert.equal(sb.py('lint', sb.plan).stdout.trim(), 'NONE')
    assert.equal(sb.py('eyes', sb.plan).stdout.trim(), 'open a')
    assert.notEqual(sb.py('feedback', sb.plan, hex('   ')).status, 0)
  } finally { sb.done() }
})

test('plan.py accept tags pending feedback with the round; steps lists only pending', () => {
  const sb = sandbox()
  try {
    sb.py('feedback', sb.plan, hex('one'))
    sb.py('feedback', sb.plan, hex('two'))
    const before = JSON.parse(sb.py('steps', sb.plan, 'dry').stdout)
    assert.deepEqual(before.feedback, ['one', 'two'])
    assert.deepEqual(JSON.parse(sb.py('accept', sb.plan).stdout), { round: 2, feedback: ['one', 'two'] })
    sb.py('feedback', sb.plan, hex('three'))
    const after = JSON.parse(sb.py('steps', sb.plan, 'dry').stdout)
    assert.deepEqual(after.feedback, ['three'])
    assert.equal(after.round, 2)
    assert.deepEqual(JSON.parse(sb.py('accept', sb.plan).stdout).round, 3)
    assert.match(sb.read(), /- \(round 2\) one\n- \(round 2\) two\n- \(round 3\) three/)
  } finally { sb.done() }
})

test('cultivate builds nothing until the restated goal is accepted', async () => {
  const sb = sandbox()
  try {
    sb.py('feedback', sb.plan, hex('make it blue'))
    const { result, calls } = await runWorkflow(sb, {})
    assert.equal(result.stopped, 'feedback not accepted')
    assert.deepEqual(result.feedback, ['make it blue'])
    assert.deepEqual(calls.filter(c => c.type !== 'gate'), [])
    assert.match(sb.read(), /^- make it blue$/m) // still pending
  } finally { sb.done() }
})

test('the re-run spawns new agents with the consolidated goal; verdict from the last round', async () => {
  const sb = sandbox()
  try {
    const first = await runWorkflow(sb, {})
    assert.equal(first.result.done, true)
    assert.equal(first.result.round, 1)
    const firstPrompts = first.calls.filter(c => c.type === 'dev' || c.type === 'qa')
    assert.ok(!firstPrompts.some(c => /round/.test(c.prompt)))

    sb.py('feedback', sb.plan, hex('make it blue'))
    const goal = 'The header is blue.'
    const second = await runWorkflow(sb, { accepted: goal })
    assert.equal(second.result.done, true)
    assert.equal(second.result.round, 2)
    assert.match(sb.read(), /^- \(round 2\) make it blue$/m)
    assert.match(sb.read(), /^status: built$/m)
    // every worker is a fresh agent call (ids restart per run here; the point is each role is spawned again, never continued)
    for (const role of ['dev', 'qa']) {
      const p = second.calls.filter(c => c.type === role)
      assert.equal(p.length, 1)
      assert.ok(p[0].prompt.includes(goal))
      assert.match(p[0].prompt, /edit them, do not rebuild them/)
    }
    assert.equal(second.calls.filter(c => c.type === 'marry').length, 1)
    const marry = second.calls.find(c => c.type === 'marry').prompt
    assert.match(marry, /update the existing notes in \.marryhut\//)
    assert.ok(marry.includes('make it blue') || marry.includes(goal))
    // the verdict is read from this round's gates: both steps ran again
    assert.deepEqual(second.result.steps.map(s => [s.n, s.exit, s.note]), [[1, 0, 'ok'], [2, 0, 'ok']])
  } finally { sb.done() }
})

test('a failing gate in the last round fails the verdict even if round one passed', async () => {
  const sb = sandbox()
  try {
    await runWorkflow(sb, {})
    sb.py('feedback', sb.plan, hex('break it'))
    writeFileSync(path.join(sb.dir, sb.plan), sb.read().replace(/(### 2\. Test a\n- owner: qa\n- gate: `)true`/, '$1false`'))
    const { result } = await runWorkflow(sb, { accepted: 'It is broken on purpose.', maxAgents: 12 })
    assert.equal(result.done, false)
    assert.notEqual(sb.read().match(/^status: (.*)$/m)[1], 'built')
  } finally { sb.done() }
})

test('cultivate skill: feedback is collected, restated until accepted, never fixed on the spot', () => {
  const human = SKILL.split('## Human check')[1].split('## Restate')[0]
  assert.match(human, /feedback/i)
  assert.match(human, /plan\.py.*feedback/)
  assert.match(human, /collected, not fixed on the spot/)
  assert.match(human, /unchanged: add nothing/)
  assert.doesNotMatch(SKILL, /Small \(up to 3 files\): fix it yourself/)
  assert.doesNotMatch(SKILL, /SendMessage/)
  const restate = SKILL.split('## Restate the feedback')[1]
  assert.match(restate, /until I accept/)
  assert.match(restate, /Build nothing/)
  assert.match(restate, /set no limit/)
  assert.match(SKILL, /new momager, dev, qa, ui and security agents/)
  assert.match(SKILL, /never continue or message an earlier one/)
  assert.match(MARRY, /overturned/)
})
