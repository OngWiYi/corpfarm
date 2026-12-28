import test from 'node:test'
import assert from 'node:assert/strict'
import { NAME, goal, plan, project, workflow } from './kit.mjs'

const on = (files, fn) => async () => { const p = project(files); try { await fn(p) } finally { p.end() } }

test('one ready note is picked without a path; drafts and built notes are not in the way',
  on({ 'goals/login.md': goal('Login'), 'goals/old.md': goal('Old', { status: 'built' }), 'goals/idea.md': goal('Idea', { status: 'draft' }) }, (p) => {
    assert.deepEqual(p.farm(['go']), { workflow: `${NAME}:farm`, args: { goal: 'goals/login.md', flat: true } })
    assert.equal(p.run().state, 'running')
  }))

test('several ready notes: the user chooses, and a word is enough',
  on({ 'goals/login.md': goal('Login', { mode: 'farm' }), 'plans/ship.md': plan('Ship') }, (p) => {
    assert.deepEqual(p.farm(['go']).choose.map((c) => c.title), ['Login', 'Ship'])
    assert.equal(p.run(), null)
    assert.deepEqual(p.farm(['go', 'login']).args, { goal: 'goals/login.md', arena: true })
    assert.equal(p.farm(['go', 'plan']).workflow, `${NAME}:cultivate`)
    assert.equal(p.farm(['go', 'ship dry']).args.dry, true)
  }))

test('nothing ready, a draft or a broken plan names the next step',
  on({ 'goals/idea.md': goal('Idea', { status: 'draft' }), 'plans/bad.md': plan('Bad', { gates: ['true', 'git status'] }) }, (p) => {
    assert.match(p.farm(['go', 'idea']).next, /:dream/)
    const bad = p.farm(['go', 'bad'])
    assert.match(bad.problems[0], /git state/)
    assert.match(bad.next, /:manifest/)
    assert.match(p.farm(['go', 'nope']).next, /:dream/)
  }))

test('a dry run does not claim the panel', on({ 'goals/a.md': goal('A') }, (p) => { p.farm(['go', 'dry']); assert.equal(p.run(), null) }))

for (const [kind, file, note] of [['goal', 'goals/a.md', goal('A')], ['plan', 'plans/a.md', plan('A')]]) {
  test(`${kind}: three changes stay in order, nothing is built before acceptance, then new agents build them`, on({ [file]: note }, async (p) => {
    const first = await workflow(p, p.farm(['go']))
    assert.ok(first.result.pass ?? first.result.done)
    const shown = p.farm(['done', 'pass'])
    assert.equal(shown.look.length, 1)
    assert.match(p.read(file), /^status: built$/m)

    // Plain chat: no note named anywhere.
    for (const [i, m] of ['make it "blue"', "don't shout\nplease", 'größer'].entries()) assert.equal(p.farm(['feedback'], m).noted, i + 1)
    assert.deepEqual(p.read(file).split('## Feedback')[1].trim().split('\n'), ['- make it "blue"', "- don't shout please", '- größer'])
    assert.equal(p.run().pending, 3)
    assert.ok(p.farm(['accepted']).problems)

    // Go ahead: only the restatement, no workflow, until it is accepted.
    const ask = p.farm(['go'])
    assert.equal(ask.workflow, undefined)
    assert.equal(ask.restate.length, 3)
    assert.ok(p.farm(['accept'], '  ').problems)
    const next = p.farm(['accept'], 'It is blue, calm and bigger.')
    assert.ok(next.workflow)
    const again = await workflow(p, next)
    assert.ok(again.result.pass ?? again.result.done)
    const devs = again.calls.filter((c) => c.type === 'dev')
    assert.equal(devs.length, first.calls.filter((c) => c.type === 'dev').length)
    for (const c of devs) { assert.match(c.prompt, /It is blue, calm and bigger\./); assert.match(c.prompt, /never rebuild them|do not rebuild them/) }
    assert.match(again.calls.find((c) => c.type === 'marry').prompt, /overturned/)

    p.farm(['done', 'pass'])
    assert.ok(p.farm(['accepted']).closed)
    assert.equal(p.run(), null)
    assert.match(p.read(file), /\(round 2\) größer/)
  }))

  test(`${kind}: a new chat, or a cleared hut, works from the note alone`, on({ [file]: note.replace('status: ready', 'status: built') }, (p) => {
    assert.equal(p.farm(['status']).built.length, 1)
    assert.equal(p.farm(['feedback'], 'add a back button').noted, 1)
    assert.equal(p.farm(['go']).restate[0], 'add a back button')
    p.farm(['accept'], 'There is a back button.')
    p.write('.marryhut/run.json', '{')
    const { args } = p.farm(['go'])
    assert.equal(args.restated ?? args.accepted, 'add a back button')
  }))
}

test('a second round keeps the first one apart', on({ 'goals/a.md': goal('A', { status: 'built' }) }, (p) => {
  p.farm(['feedback'], 'one'); p.farm(['accept'], 'One.'); p.farm(['done', 'pass'])
  p.farm(['feedback'], 'two')
  assert.deepEqual(p.farm(['go']).restate, ['two'])
  assert.equal(p.farm(['accept'], 'Two.').args.restated, 'Two.')
}))

test('a plan halts at the first gate that still fails and is never called done', on({ 'plans/a.md': plan('A', { gates: ['true', 'false', 'true'] }) }, async (p) => {
  const { result, calls } = await workflow(p, p.farm(['go']), (type) => (type === 'momager' ? { steps: [{ title: 'Again', owner: 'dev', gate: 'false', size: 'small', body: 'x' }] } : undefined))
  assert.equal(result.done, false)
  assert.equal(result.halted, 2)
  assert.ok(!calls.some((c) => /step 3/.test(c.label)))
  assert.ok(p.farm(['done', 'pass']).problems)
  assert.equal(p.farm(['done', 'fail', 'step 2']).result, 'fail')
  assert.equal(p.run().why, 'step 2')
}))

test('strikes belong to one run', on({ 'goals/a.md': goal('A'), '.marryhut/strikes/a.md': '- x\n- y\n' }, (p) => { p.farm(['go']); assert.ok(!p.has('.marryhut/strikes/a.md')) }))

test('outside the farm the review skill is told to step aside', on({ 'readme.md': 'x' }, (p) => assert.match(p.farm(['feedback'], 'x').next, /not farm work/)))

test('notes in vault/ work too', on({ 'vault/goals/a.md': goal('A') }, (p) => assert.equal(p.farm(['go']).args.goal, 'vault/goals/a.md')))
