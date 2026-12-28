#!/usr/bin/env node
// ui/ is the single source. Plugins cannot import outside their own dir, so each ships a copy in hooks/ui/.
// Usage: node scripts/sync-ui.mjs [--check]   (--check exits 1 when a copy differs)
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = path.join(root, 'ui')
const PLUGINS = ['dreamfarm', 'manifestfarm']
const isCheck = process.argv.includes('--check')

// Runtime files only: engine.tsx, themes.mjs, lib/**. Never ui/test or themes.json (tooling mirror).
function list(dir, rel = '') {
  const out = []
  for (const d of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const r = path.join(rel, d.name)
    if (d.isDirectory()) { if (rel === '' && d.name !== 'lib') continue; out.push(...list(dir, r)) }
    else if (rel !== '' || d.name === 'engine.tsx' || d.name === 'themes.mjs') out.push(r)
  }
  return out.sort()
}

const same = (a, b) => fs.existsSync(b) && fs.readFileSync(a).equals(fs.readFileSync(b))
const files = list(src)
let bad = 0
for (const name of PLUGINS) {
  const dest = path.join(root, 'plugins', name, 'hooks', 'ui')
  const have = fs.existsSync(dest) ? list(dest) : []
  for (const f of files) {
    if (same(path.join(src, f), path.join(dest, f))) continue
    if (isCheck) { console.error(`out of sync: plugins/${name}/hooks/ui/${f}`); bad++ }
    else { fs.mkdirSync(path.dirname(path.join(dest, f)), { recursive: true }); fs.copyFileSync(path.join(src, f), path.join(dest, f)) }
  }
  for (const f of have.filter((f) => !files.includes(f))) {
    if (isCheck) { console.error(`stale copy: plugins/${name}/hooks/ui/${f}`); bad++ }
    else fs.rmSync(path.join(dest, f))
  }
}
if (isCheck && bad) { console.error('run: npm run sync'); process.exit(1) }
console.log(isCheck ? 'ui copies in sync' : `synced ${files.length} files to ${PLUGINS.length} plugins`)
