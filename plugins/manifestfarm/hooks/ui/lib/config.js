'use strict'
// User-wide farm settings: ~/.claude/corpfarm/config.json. Pure node, no dependencies.
const fs = require('fs')
const os = require('os')
const path = require('path')

const THEMES = Object.keys(require('../themes.json'))
const LAYOUTS = ['panel', 'band', 'both']
const IDES = ['auto', 'webstorm', 'intellij', 'vscode', 'cursor', 'claude', 'notepadpp']
const DEFAULTS = { theme: 'modern', layout: 'panel', ide: 'auto' }
const KEYS = ['theme', 'layout', 'ide']

// Executables that identify each IDE on PATH (or at a well-known Windows path).
const IDE_BINS = {
  webstorm: ['webstorm', 'webstorm64'],
  intellij: ['idea', 'idea64'],
  vscode: ['code'],
  cursor: ['cursor'],
  notepadpp: ['notepad++'],
}
const IDE_PATHS = {
  notepadpp: ['C:\\Program Files\\Notepad++\\notepad++.exe', 'C:\\Program Files (x86)\\Notepad++\\notepad++.exe'],
}

function configPath(home = os.homedir()) {
  return path.join(home, '.claude', 'corpfarm', 'config.json')
}

function onPath(name, env = process.env) {
  const exts = process.platform === 'win32' ? ['', ...(env.PATHEXT || '.EXE;.CMD;.BAT').split(';')] : ['']
  for (const dir of (env.PATH || env.Path || '').split(path.delimiter).filter(Boolean)) {
    for (const ext of exts) {
      try {
        if (fs.statSync(path.join(dir, name + ext)).isFile()) return true
      } catch {
        // not here
      }
    }
  }
  return false
}

// IDE names found on this machine. `claude` is always there. `has(bin)` is injectable for tests.
const isFile = p => { try { return fs.statSync(p).isFile() } catch { return false } }
function detectIdes(has = onPath, exists = isFile) {
  const found = []
  for (const [ide, bins] of Object.entries(IDE_BINS)) {
    const hit = bins.some(b => has(b)) || (IDE_PATHS[ide] || []).some(exists)
    if (hit) found.push(ide)
  }
  return [...found, 'claude']
}

// Returns an error string, or null when the value is valid for the key.
function check(key, value, detected) {
  if (key === 'theme') return THEMES.includes(value) ? null : `theme must be one of: ${THEMES.join(', ')} (got "${value}")`
  if (key === 'layout') return LAYOUTS.includes(value) ? null : `layout must be one of: ${LAYOUTS.join(', ')} (got "${value}")`
  if (key === 'ide') {
    const ok = ['auto', ...detected]
    if (ok.includes(value)) return null
    return IDES.includes(value)
      ? `ide "${value}" was not detected on this machine; available: ${ok.join(', ')}`
      : `ide must be one of: ${ok.join(', ')} (got "${value}")`
  }
  return `unknown setting "${key}"; settings are: ${KEYS.join(', ')}`
}

// Reads the file on every call (the pane re-reads at session start and after the command). Bad or missing values fall back to defaults.
function load(home) {
  let raw = {}
  try {
    raw = JSON.parse(fs.readFileSync(configPath(home), 'utf8'))
  } catch {
    // missing or unreadable: defaults
  }
  const cfg = { ...DEFAULTS }
  for (const k of KEYS) {
    if (k === 'ide' ? IDES.includes(raw[k]) : check(k, raw[k], []) === null) cfg[k] = raw[k]
  }
  return cfg
}

function save(cfg, home) {
  const file = configPath(home)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n')
}

// The IDE to actually use: auto picks the first detected, an IDE that has gone missing falls back to claude.
function effectiveIde(cfg, detected) {
  if (cfg.ide === 'auto') return detected[0] || 'claude'
  return detected.includes(cfg.ide) ? cfg.ide : 'claude'
}

module.exports = { THEMES, LAYOUTS, IDES, DEFAULTS, KEYS, configPath, detectIdes, check, load, save, effectiveIde }
