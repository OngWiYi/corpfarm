// User-wide farm settings: ~/.claude/corpfarm/config.json. Pure: no Node built-ins, no I/O.
// The engine reads and writes the file through $.fs and passes text and found paths in.
import { themes } from '../themes.mjs'

export const THEMES = Object.keys(themes)
export const LAYOUTS = ['panel', 'band', 'both']
export const IDES = ['auto', 'webstorm', 'intellij', 'vscode', 'cursor', 'claude', 'notepadpp']
export const DEFAULTS = { theme: 'modern', layout: 'panel', ide: 'auto' }
export const KEYS = ['theme', 'layout', 'ide']
export const CONFIG_REL = '.claude/corpfarm/config.json'

// Executables that identify each IDE on PATH (or at a well-known Windows path).
const IDE_BINS = {
  webstorm: ['webstorm', 'webstorm64'],
  intellij: ['idea', 'idea64'],
  vscode: ['code'],
  cursor: ['cursor'],
  notepadpp: ['notepad++'],
}
const IDE_PATHS = {
  notepadpp: ['C:/Program Files/Notepad++/notepad++.exe', 'C:/Program Files (x86)/Notepad++/notepad++.exe'],
}

const slash = (p) => String(p).split(String.fromCharCode(92)).join('/')

// `home` as given by the machine (backslashes ok). Always `/`-separated, no trailing slash.
export function configPath(home) {
  return `${slash(home).replace(/\/+$/, '')}/${CONFIG_REL}`
}

/**
 * Every file that would prove an IDE is installed, per IDE.
 * env: { platform, path, pathext } (strings as the machine gave them; any may be undefined).
 */
export function ideCandidates(env = {}) {
  const win = env.platform === 'win32'
  const exts = win ? ['', ...String(env.pathext || '.EXE;.CMD;.BAT').split(';').filter(Boolean)] : ['']
  const dirs = String(env.path || '')
    .split(win ? ';' : ':')
    .filter(Boolean)
    .map((d) => slash(d).replace(/\/+$/, ''))
  const out = {}
  for (const [ide, bins] of Object.entries(IDE_BINS)) {
    const files = []
    for (const d of dirs) for (const b of bins) for (const x of exts) files.push(`${d}/${b}${x}`)
    if (win) files.push(...(IDE_PATHS[ide] || []))
    out[ide] = files
  }
  return out
}

/** IDE names found on this machine, `claude` always last. `exists(path)` may be sync or async. */
export async function detectIdes(env, exists) {
  const cands = ideCandidates(env)
  const found = []
  for (const [ide, files] of Object.entries(cands)) {
    let hit = false
    for (const f of files) {
      let ok = false
      try {
        ok = await exists(f)
      } catch {
        ok = false
      }
      if (ok) {
        hit = true
        break
      }
    }
    if (hit) found.push(ide)
  }
  return [...found, 'claude']
}

// Returns an error string, or null when the value is valid for the key.
export function check(key, value, detected) {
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

// Text of the config file (or null when missing). Bad or missing values fall back to defaults.
export function parse(text) {
  let raw = {}
  try {
    const v = JSON.parse(String(text ?? ''))
    if (v !== null && typeof v === 'object') raw = v
  } catch {
    // missing or unreadable: defaults
  }
  const cfg = { ...DEFAULTS }
  for (const k of KEYS) {
    if (k === 'ide' ? IDES.includes(raw[k]) : check(k, raw[k], []) === null) cfg[k] = raw[k]
  }
  return cfg
}

export const serialize = (cfg) => JSON.stringify(cfg, null, 2) + '\n'

// The IDE to actually use: auto picks the first detected, an IDE that has gone missing falls back to claude.
export function effectiveIde(cfg, detected) {
  if (cfg.ide === 'auto') return detected[0] || 'claude'
  return detected.includes(cfg.ide) ? cfg.ide : 'claude'
}
