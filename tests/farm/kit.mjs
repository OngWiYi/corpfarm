// A throwaway project, the plugin's scripts, and a runner for its workflows with fake agents.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const plugins = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../plugins')
export const NAME = readdirSync(plugins).find((d) => !d.startsWith('.'))
export const ROOT = path.join(plugins, NAME)

export const goal = (title, { status = 'ready', mode = 'flat', gate = 'true' } = {}) => `---
title: "${title}"
status: ${status}
mode: ${mode}
---

## Problem
p
## Goal
g
## Done when
- \`${gate}\`
- eyes: the ${title} page
## Out of scope
o
`
export const plan = (title, { status = 'ready', gates = ['true', 'true'] } = {}) => `---
title: "${title}"
status: ${status}
---

## Steps
${gates.map((g, i) => `### ${i + 1}. Step ${i + 1}\n- owner: dev\n- gate: \`${g}\`\nDo it.\n`).join('\n')}
## Outcome
done
- eyes: open it
`

export function project(files, { claudeProject = false } = {}) {
  // These tests may themselves run inside a Claude project.
  const env = { ...process.env, CLAUDE_CODE_PROJECTS_SESSION: claudeProject ? '1' : '' }
  const dir = mkdtempSync(path.join(tmpdir(), 'farm-'))
  for (const [f, t] of Object.entries(files)) { mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); writeFileSync(path.join(dir, f), t) }
  const at = (f) => path.join(dir, f)
  return {
    dir,
    read: (f) => readFileSync(at(f), 'utf8'),
    write: (f, t) => writeFileSync(at(f), t),
    has: (f) => existsSync(at(f)),
    run: () => (existsSync(at('.marryhut/run.json')) ? JSON.parse(readFileSync(at('.marryhut/run.json'), 'utf8')) : null),
    script: (name, ...args) => spawnSync('python3', ['-I', path.join(ROOT, 'scripts', name), ...args], { cwd: dir, env, encoding: 'utf8' }),
    farm: (args, input = '') => {
      const r = spawnSync('python3', ['-I', path.join(ROOT, 'scripts/farm.py'), ...args], { cwd: dir, env, input, encoding: 'utf8' })
      if (!r.stdout.trim().startsWith('{')) throw new Error(r.stdout + r.stderr)
      return JSON.parse(r.stdout)
    },
    end: () => rmSync(dir, { recursive: true, force: true }),
  }
}

/** Runs a workflow. Gate agents run their command for real; `answer(type, prompt, calls)` plays the others. */
export async function workflow(p, { workflow: name, args }, answer = () => undefined) {
  const src = readFileSync(path.join(ROOT, 'workflows', `${name.split(':')[1]}.js`), 'utf8').replace(/export const meta = \{[\s\S]*?\r?\n\}\r?\n/, '')
  const calls = []
  const agent = async (prompt, o) => {
    const type = o.agentType.replace(`${NAME}:`, '')
    calls.push({ type, prompt, label: o.label })
    const said = answer(type, prompt, calls)
    if (said !== undefined) return said
    if (type === 'gate') {
      const cmd = prompt.includes('Command: ') ? prompt.split('Command: ')[1] : [...p.read(args.goal).split('## Done when')[1].split('\n## ')[0].matchAll(/`([^`]+)`/g)].map((m) => m[1]).join(' && ')
      const r = spawnSync('bash', ['-c', cmd], { cwd: p.dir, encoding: 'utf8' })
      return { exit: r.status, out: r.stdout + r.stderr, tail: r.stdout + r.stderr }
    }
    return type === 'marry' ? { changed: 'NONE' } : { status: 'done', note: 'ok' }
  }
  const run = new (Object.getPrototypeOf(async function () {}).constructor)('args', 'agent', 'parallel', 'phase', 'log', src)
  const result = await run(args, agent, (fs) => Promise.all(fs.map((f) => f())), () => {}, () => {})
  return { result, calls }
}
