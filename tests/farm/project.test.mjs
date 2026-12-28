// Project mode: inside a Claude project the project hands out the work, so the farm starts no boss and no workflow.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { NAME, ROOT, goal, plan, project } from './kit.mjs'

const on = (files, fn) => () => { const p = project(files, { claudeProject: true }); try { fn(p) } finally { p.end() } }
const git = (cwd, ...a) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout }

test('a project is noticed at session start; anywhere else the farm stays silent', () => {
  const { command } = JSON.parse(readFileSync(path.join(ROOT, 'hooks/hooks.json'), 'utf8')).hooks.SessionStart[0].hooks[0]
  const start = (v) => spawnSync('bash', ['-c', command], { env: { ...process.env, CLAUDE_PLUGIN_ROOT: ROOT, CLAUDE_CODE_PROJECTS_SESSION: v }, encoding: 'utf8' })
  const here = start('1')
  assert.equal(here.status, 0)
  assert.match(here.stdout, new RegExp(`${NAME} in a Claude project`))
  assert.match(here.stdout, /start no megalord/)
  assert.doesNotMatch(here.stdout, /\{(F|ROOT|NAME)\}/)
  for (const [f] of here.stdout.matchAll(/\/[^\s`;]+\.(?:md|py)\b/g)) assert.ok(readFileSync(f), f)
  const away = start('')
  assert.deepEqual([away.status, away.stdout, away.stderr], [0, '', ''])
})

for (const [kind, note] of [['goal', goal('A', { mode: 'farm' })], ['plan', plan('A')]]) {
  test(`${kind}: the thread builds, no workflow is named, not even for a big one or a round of changes`, on({ [`${kind}s/a.md`]: note }, (p) => {
    assert.match(p.farm(['go', 'dry']).next, /Ask: build it/)
    assert.equal(p.run(), null)
    const go = p.farm(['go'])
    assert.equal(go.workflow, undefined)
    assert.match(go.next, /no Workflow, no farm bosses/)
    assert.equal(p.farm(['check']).result, 'pass')
    assert.match(p.read(`${kind}s/a.md`), /^status: built$/m)
    p.farm(['feedback'], 'bluer')
    assert.deepEqual(p.farm(['go']).restate, ['bluer'])
    assert.match(p.farm(['check']).problems[0], /not accepted/)
    const again = p.farm(['accept'], 'It is bluer.')
    assert.equal(again.workflow, undefined)
    assert.equal(again.accepted, 'It is bluer.')
    assert.match(again.next, /never rebuild/)
    assert.equal(p.farm(['check']).result, 'pass')
    assert.ok(p.farm(['accepted']).closed)
  }))
}

test('nothing is built or checked from a draft', on({ 'goals/a.md': goal('A', { status: 'draft' }) }, (p) => {
  assert.match(p.farm(['go', 'a']).problems[0], /not ready/)
  assert.match(p.farm(['check', 'a']).next, /before the user says yes/)
}))

test('a failing check is never called done, whoever says so', on({ 'goals/a.md': goal('A', { gate: 'echo broken; test -f made.txt' }) }, (p) => {
  p.farm(['go'])
  for (const words of [['check'], ['done', 'pass']]) {
    const r = p.farm(words)
    assert.equal(r.result, 'fail')
    assert.equal(r.failing[0].tail, 'broken')
  }
  assert.match(p.read('goals/a.md'), /^status: ready$/m)
  p.write('made.txt', '')
  assert.equal(p.farm(['check']).result, 'pass')
  assert.equal(p.run().state, 'review')
}))

test('a command that prints fail but exits 0 is a failing check', on({ 'goals/a.md': goal('A', { gate: 'echo fail' }) }, (p) => {
  p.farm(['go'])
  assert.equal(p.farm(['check']).result, 'fail')
}))

test('a plan halts at the first step that is not there yet', on({ 'plans/a.md': plan('A', { gates: ['true', 'test -f two', 'touch three'] }) }, (p) => {
  p.farm(['go'])
  const r = p.farm(['check'])
  assert.deepEqual(r.failing.map((f) => f.step), [2])
  assert.ok(!p.has('three'))
  assert.match(p.read('plans/a.md'), /^status: ready$/m)
  p.write('two', '')
  assert.equal(p.farm(['check']).checks, 3)
}))

test('waiting changes and filed notes are there in a fresh checkout', on({ 'goals/a.md': goal('A'), '.marryhut/old.md': 'x' }, (p) => {
  p.farm(['go']); p.farm(['check']); p.farm(['feedback'], 'add a back button')
  assert.equal(p.script('marryhut.py', 'index').status, 0) // makes vault/ hers, and keeps the hut out of git
  p.write('vault/colour.md', '---\ntitle: Colour\n---\nThe button is blue.\n')
  git(p.dir, 'init', '-q'); p.script('marryhut.py', 'index')
  git(p.dir, 'add', '-A'); git(p.dir, 'commit', '-qm', 'x')
  assert.ok(!git(p.dir, 'ls-files').includes('.marryhut'))
  const fresh = mkdtempSync(path.join(tmpdir(), 'fresh-'))
  try {
    git(fresh, 'clone', '-q', p.dir, '.')
    const say = (name, ...a) => spawnSync('python3', ['-I', path.join(ROOT, 'scripts', name), ...a], { cwd: fresh, env: { ...process.env, CLAUDE_CODE_PROJECTS_SESSION: '1' }, encoding: 'utf8' }).stdout
    assert.deepEqual(JSON.parse(say('farm.py', 'go')).restate, ['add a back button'])
    assert.match(say('marryhut.py', 'find', 'colour'), /vault\/colour\.md/)
  } finally { rmSync(fresh, { recursive: true, force: true }) }
}))

test('outside a project notes stay where they were', () => {
  const p = project({ '.marryhut/a.md': '---\ntitle: Blue\ndescription: x\n---\n' })
  try { assert.match(p.script('marryhut.py', 'find', 'blue').stdout, /\.marryhut\/a\.md/); assert.ok(!p.has('vault')) } finally { p.end() }
})
