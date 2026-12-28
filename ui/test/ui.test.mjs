import test from 'node:test'
import assert from 'node:assert'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { themes } from '../themes.mjs'
import * as cfg from '../lib/config.mjs'
import * as settings from '../lib/settings.mjs'
import * as model from '../lib/model.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const some = ['vscode', 'cursor', 'claude']
const file = '/home/u/.claude/corpfarm/config.json'
const ctx = (c = cfg.DEFAULTS, detected = some) => ({ cfg: { ...c }, detected, file })

test('themes.mjs mirrors themes.json and has every colour and icon', () => {
  assert.deepStrictEqual(themes, JSON.parse(fs.readFileSync(path.join(here, '..', 'themes.json'), 'utf8')))
  for (const n of ['modern', 'playful', 'clean', 'neon']) {
    for (const k of ['accent', 'muted', 'ok', 'warn', 'bad']) assert.ok(themes[n][k], `${n}.${k}`)
    for (const k of ['pending', 'running', 'passed', 'failed', 'gate']) assert.ok(themes[n].icons[k], `${n}.icons.${k}`)
  }
})

test('runtime modules use no Node built-ins and no require', () => {
  const dirs = [path.join(here, '..'), path.join(here, '..', 'lib')]
  for (const d of dirs) {
    for (const f of fs.readdirSync(d).filter((f) => /\.(mjs|tsx)$/.test(f))) {
      const src = fs.readFileSync(path.join(d, f), 'utf8')
      assert.ok(!/require\(|from '(fs|os|path|node:[a-z]+)'|process\.(env|platform)/.test(src), f)
      for (const m of src.matchAll(/from '([^']+)'/g)) assert.ok(m[1] === 'claude-code' || m[1].startsWith('.'), `${f}: ${m[1]}`)
    }
  }
})

test('no arguments prints defaults and writes nothing', () => {
  const r = settings.run('', ctx())
  assert.ok(r.ok && r.next === undefined)
  assert.match(r.text, /theme:\s+modern[\s\S]*layout:\s+panel[\s\S]*ide:\s+auto/)
  assert.ok(r.text.includes(file))
})

test('valid values produce the config to save, which round-trips', () => {
  const r = settings.run('theme neon layout=both ide cursor', ctx())
  assert.ok(r.ok)
  assert.deepStrictEqual(r.next, { theme: 'neon', layout: 'both', ide: 'cursor' })
  assert.deepStrictEqual(cfg.parse(cfg.serialize(r.next)), r.next)
})

test('invalid values are rejected with a message and nothing is saved', () => {
  let r = settings.run('theme loud', ctx())
  assert.ok(!r.ok && !r.next && /modern, playful, clean, neon/.test(r.text))
  r = settings.run('layout side', ctx())
  assert.ok(!r.ok && /panel, band, both/.test(r.text))
  r = settings.run('ide webstorm', ctx()) // not detected
  assert.ok(!r.ok && /not detected/.test(r.text))
  r = settings.run('theme neon layout nope', ctx())
  assert.ok(!r.ok && !r.next)
  assert.ok(!settings.run('colour red', ctx()).ok)
  assert.ok(!settings.run('theme', ctx()).ok)
})

test('ide detection: injected exists, claude always last, PATHEXT and well-known paths', async () => {
  assert.deepStrictEqual((await cfg.detectIdes({ platform: 'linux', path: '/usr/bin' }, () => false)), ['claude'])
  const linux = { platform: 'linux', path: '/usr/bin:/opt/bin' }
  assert.deepStrictEqual(await cfg.detectIdes(linux, async (p) => p === '/opt/bin/cursor' || p === '/usr/bin/idea'), ['intellij', 'cursor', 'claude'])
  const win = { platform: 'win32', path: 'C:\\Tools;C:\\Bin\\', pathext: '.EXE;.CMD' }
  assert.deepStrictEqual(await cfg.detectIdes(win, (p) => p === 'C:/Bin/code.CMD'), ['vscode', 'claude'])
  assert.deepStrictEqual(await cfg.detectIdes(win, (p) => p === 'C:/Program Files/Notepad++/notepad++.exe'), ['notepadpp', 'claude'])
  assert.deepStrictEqual(await cfg.detectIdes({ platform: 'linux', path: '/x' }, () => { throw new Error('denied') }), ['claude'])
  assert.strictEqual(cfg.effectiveIde({ ide: 'auto' }, ['claude']), 'claude')
  assert.strictEqual(cfg.effectiveIde({ ide: 'vscode' }, ['claude']), 'claude')
  assert.strictEqual(cfg.effectiveIde({ ide: 'auto' }, ['cursor', 'claude']), 'cursor')
})

test('config path is home-relative with forward slashes; corrupt or missing file gives defaults', () => {
  assert.strictEqual(cfg.configPath('C:\\Users\\me\\'), 'C:/Users/me/.claude/corpfarm/config.json')
  assert.deepStrictEqual(cfg.parse('{ nope'), cfg.DEFAULTS)
  assert.deepStrictEqual(cfg.parse(''), cfg.DEFAULTS)
  assert.deepStrictEqual(cfg.parse('{"theme":"clean","layout":"bad","ide":"vscode"}'), { theme: 'clean', layout: 'panel', ide: 'vscode' })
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
    for (const l of lines) assert.ok(Array.from(l).length <= model.WIDTH, `too wide (${theme}): ${l}`)
  }
  const only = model.toLines(model.build({ ...state, installed: { manifestfarm: true } }, { theme: 'modern' }))
  assert.ok(!only.includes('DREAMFARM') && only.includes('MANIFESTFARM'))
  assert.deepStrictEqual(model.toLines(model.build({ installed: {} }, { theme: 'modern' })), ['no farm plugin installed'])
})

test('plan rows carry owner, state tone and gate result', () => {
  const m = model.build(state, { theme: 'clean' })
  const rows = m.sections.find((s) => s.title === 'manifestfarm').rows
  assert.ok(rows.some((r) => r.tone === 'ok') && rows.some((r) => r.tone === 'bad') && rows.some((r) => /@qa .*fail/.test(r.text)))
  assert.ok(rows.some((r) => /@dev .*pass/.test(r.text)))
})
