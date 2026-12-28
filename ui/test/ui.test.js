'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const themes = require('../themes.json')
const cfg = require('../lib/config')
const settings = require('../lib/settings')
const model = require('../lib/model')

const home = () => fs.mkdtempSync(path.join(os.tmpdir(), 'farm-ui-'))
const some = ['vscode', 'cursor', 'claude']

test('themes have every colour and icons', () => {
  for (const n of ['modern', 'playful', 'clean', 'neon']) {
    for (const k of ['accent', 'muted', 'ok', 'warn', 'bad']) assert.ok(themes[n][k], `${n}.${k}`)
    for (const k of ['pending', 'running', 'passed', 'failed', 'gate']) assert.ok(themes[n].icons[k], `${n}.icons.${k}`)
  }
})

test('no arguments prints defaults; values persist', () => {
  const h = home()
  assert.match(settings.run('', { home: h, detected: some }).text, /theme:\s+modern[\s\S]*layout:\s+panel[\s\S]*ide:\s+auto/)
  assert.ok(settings.run('theme neon layout=both ide cursor', { home: h, detected: some }).ok)
  assert.deepStrictEqual(cfg.load(h), { theme: 'neon', layout: 'both', ide: 'cursor' })
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(cfg.configPath(h), 'utf8')), { theme: 'neon', layout: 'both', ide: 'cursor' })
})

test('invalid values are rejected with a message and nothing is saved', () => {
  const h = home()
  let r = settings.run('theme loud', { home: h, detected: some })
  assert.ok(!r.ok && /modern, playful, clean, neon/.test(r.text))
  r = settings.run('layout side', { home: h, detected: some })
  assert.ok(!r.ok && /panel, band, both/.test(r.text))
  r = settings.run('ide webstorm', { home: h, detected: some }) // not detected
  assert.ok(!r.ok && /not detected/.test(r.text))
  r = settings.run('theme neon layout nope', { home: h, detected: some })
  assert.ok(!r.ok)
  assert.ok(!fs.existsSync(cfg.configPath(h)))
  assert.ok(!settings.run('colour red', { home: h, detected: some }).ok)
})

test('ide: claude is always detected, falls back to claude when none', () => {
  assert.deepStrictEqual(cfg.detectIdes(() => false, () => false).slice(-1), ['claude'])
  assert.deepStrictEqual(cfg.detectIdes(b => b === 'cursor' || b === 'idea', () => false).filter(x => x !== 'claude'), ['intellij', 'cursor'])
  assert.strictEqual(cfg.effectiveIde({ ide: 'auto' }, ['claude']), 'claude')
  assert.strictEqual(cfg.effectiveIde({ ide: 'vscode' }, ['claude']), 'claude')
  assert.strictEqual(cfg.effectiveIde({ ide: 'auto' }, ['cursor', 'claude']), 'cursor')
})

test('config is re-read on every load; corrupt file gives defaults', () => {
  const h = home()
  settings.run('theme clean', { home: h, detected: some })
  assert.strictEqual(cfg.load(h).theme, 'clean')
  fs.writeFileSync(cfg.configPath(h), '{ nope')
  assert.deepStrictEqual(cfg.load(h), cfg.DEFAULTS)
})

const state = {
  installed: { dreamfarm: true, manifestfarm: true },
  workers: [{ role: 'dev', task: 'build the thing with a rather long description that overflows the pane', state: 'run' }],
  plan: {
    title: 'Ship the very long plan title that would never fit the default pane width',
    steps: [
      { title: 'write', owner: 'dev', state: 'passed', gate: { passed: true } },
      { title: 'test', owner: 'qa', state: 'failed', gate: { passed: false } },
      { title: 'ship', owner: 'megalord', state: 'pending' },
    ],
  },
}

test('panel shows both plugins, only installed ones, and fits the pane width', () => {
  for (const theme of Object.keys(themes)) {
    const lines = model.toLines(model.build(state, { theme }))
    assert.ok(lines.includes('DREAMFARM') && lines.includes('MANIFESTFARM'))
    for (const l of lines) assert.ok([...l].length <= model.WIDTH + 0 || /[^\x00-\x7f]/.test(l), l)
    for (const l of lines) assert.ok(Array.from(l).length <= model.WIDTH, `too wide (${theme}): ${l}`)
  }
  const only = model.toLines(model.build({ ...state, installed: { manifestfarm: true } }, { theme: 'modern' }))
  assert.ok(!only.includes('DREAMFARM') && only.includes('MANIFESTFARM'))
  assert.deepStrictEqual(model.toLines(model.build({ installed: {} }, { theme: 'modern' })), ['no farm plugin installed'])
})

test('plan rows carry owner, state tone and gate result', () => {
  const m = model.build(state, { theme: 'clean' })
  const rows = m.sections.find(s => s.title === 'manifestfarm').rows
  assert.ok(rows.some(r => r.tone === 'ok') && rows.some(r => r.tone === 'bad') && rows.some(r => /@qa .*fail/.test(r.text)))
  assert.ok(rows.some(r => /@dev .*pass/.test(r.text)))
})
