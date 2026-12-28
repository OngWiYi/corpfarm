#!/usr/bin/env node
// Every plugin.json has a valid semver version; marketplace entries match plugin directories and versions.
const fs = require('fs')
const path = require('path')
const root = path.resolve(__dirname, '..')
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/
const errors = []
const readJson = (p) => {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')) } catch (e) { errors.push(`${path.relative(root, p)}: ${e.message}`); return null }
}

const pluginsDir = path.join(root, 'plugins')
const dirs = fs.readdirSync(pluginsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
const versions = {}
for (const d of dirs) {
  const p = path.join(pluginsDir, d, '.claude-plugin', 'plugin.json')
  if (!fs.existsSync(p)) { errors.push(`plugins/${d}: missing .claude-plugin/plugin.json`); continue }
  const j = readJson(p)
  if (!j) continue
  if (j.name !== d) errors.push(`plugins/${d}: plugin.json name "${j.name}" differs from directory`)
  if (typeof j.version !== 'string' || !SEMVER.test(j.version)) errors.push(`plugins/${d}: invalid semver "${j.version}"`)
  versions[d] = j.version
}

const mp = readJson(path.join(root, '.claude-plugin', 'marketplace.json'))
if (mp) {
  const names = (mp.plugins || []).map((e) => e.name)
  for (const e of mp.plugins || []) {
    const dir = path.basename(String(e.source || ''))
    if (!dirs.includes(dir)) errors.push(`marketplace: "${e.name}" source ${e.source} has no plugin directory`)
    else if (dir !== e.name) errors.push(`marketplace: "${e.name}" source directory is "${dir}"`)
    if (e.version !== versions[dir]) errors.push(`marketplace: "${e.name}" version ${e.version} differs from plugin.json ${versions[dir]}`)
  }
  for (const d of dirs) if (!names.includes(d)) errors.push(`marketplace: plugin directory "${d}" is not listed`)
}

if (errors.length) { console.error(errors.map((e) => 'FAIL ' + e).join('\n')); process.exit(1) }
console.log('versions ok: ' + Object.entries(versions).map(([k, v]) => `${k}@${v}`).join(', '))
