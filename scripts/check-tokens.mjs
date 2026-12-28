#!/usr/bin/env node
// What the plugin costs in prompt text. Limits are what it cost before the merge; agents are counted in tests/farm.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { tokenLimits: LIMIT } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const dir = path.join(root, 'plugins', fs.readdirSync(path.join(root, 'plugins')).find((d) => !d.startsWith('.')))
const text = (f) => fs.readFileSync(path.join(dir, f), 'utf8')
const bytes = (fs_) => fs_.reduce((n, f) => n + Buffer.byteLength(text(f)), 0)

const always = [
  ...fs.readdirSync(path.join(dir, 'agents')).map((f) => `agents/${f}`),
  ...fs.readdirSync(path.join(dir, 'skills')).map((d) => `skills/${d}/SKILL.md`),
].map((f) => text(f).split('---')[1]).filter((fm) => !fm.includes('disable-model-invocation: true'))
  .reduce((n, fm) => n + Buffer.byteLength(/^description: (.*)$/m.exec(fm)[1]), 0)

const WORK = ['worker.md', 'skills/megafarm/SKILL.md', 'agents/dev.md', 'agents/gate.md', 'agents/marry.md']
const cost = {
  everySession: always,
  smallBuild: bytes([...WORK, 'skills/dream/SKILL.md', 'goal.template.md', 'agents/toxic-queen.md']),
  changeRound: bytes([...WORK, 'skills/review/SKILL.md']),
  projectSession: bytes(['project.md']), // read at the start of each thread of a Claude project, nowhere else
}
let bad = false
for (const [k, n] of Object.entries(cost)) {
  const over = n > LIMIT[k]
  bad ||= over
  console.log(`${over ? 'FAIL' : 'ok  '} ${k}: ${n} of ${LIMIT[k]} bytes`)
}
process.exit(bad ? 1 : 0)
