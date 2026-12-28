#!/usr/bin/env node
// Draws the panel through the real mod host. Tests may not live in the plugin (it ships whole), so they join a copy.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// The newest Claude Code here: the desktop app brings its own, often newer than the one on PATH.
const app = path.join(os.homedir(), 'Library/Application Support/Claude/claude-code')
const inApp = fs.existsSync(app) ? fs.globSync('*/*/claude.app/Contents/MacOS/claude', { cwd: app }).map((f) => path.join(app, f)) : []
const rank = (v) => v.reduce((n, x) => n * 1000 + x, 0)
const found = ['claude', ...inApp].map((bin) => ({ bin, v: /^(\d+)\.(\d+)\.(\d+)/.exec(spawnSync(bin, ['--version'], { encoding: 'utf8' }).stdout ?? '')?.slice(1).map(Number) }))
  .filter((c) => c.v).sort((a, b) => rank(b.v) - rank(a.v))
if (!found.length) { console.log('mod tests skipped: no claude CLI here'); process.exit(0) }
const { bin, v } = found[0]
console.log(`mod tests on Claude Code ${v.join('.')}`)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const name = fs.readdirSync(path.join(root, 'plugins')).find((d) => !d.startsWith('.'))
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mod-'))
try {
  fs.cpSync(path.join(root, 'plugins', name), tmp, { recursive: true })
  fs.cpSync(path.join(root, 'tests/mod'), path.join(tmp, 'tests'), { recursive: true })
  if (rank(v) < rank([2, 1, 358])) { fs.rmSync(path.join(tmp, 'tests/crew.test.tsx')); console.log('crew test skipped: needs Claude Code 2.1.358') }
  process.exitCode = spawnSync(bin, ['plugin', 'test', tmp], { stdio: 'inherit' }).status ?? 1
} finally { fs.rmSync(tmp, { recursive: true, force: true }) }
