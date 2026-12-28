#!/usr/bin/env node
// A plugin dir is copied whole on install, and package.json/lockfiles trigger an install. Keep them lean.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BANNED = ['package.json', 'package-lock.json', 'node_modules', 'coverage', 'test', 'tests', 'tsconfig.json', 'extension', 'extensions']
const dir = path.join(root, 'plugins')
const errors = []
for (const d of fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory())) {
  for (const b of BANNED) if (fs.existsSync(path.join(dir, d.name, b))) errors.push(`plugins/${d.name}/${b}`)
}
if (errors.length) { console.error('not lean:\n  ' + errors.join('\n  ')); process.exit(1) }
console.log('plugins are lean')
