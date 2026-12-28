// User configuration: defaults, validation and layering.
// Pure: no Node built-ins, no claude-code imports.

export const THEMES = Object.freeze(['sakura', 'night', 'modern', 'playful', 'clean', 'neon'])
export const LAYOUTS = Object.freeze(['panel', 'band', 'both'])
export const IDE_IDS = Object.freeze(['webstorm', 'intellij', 'vscode', 'cursor', 'claude', 'notepadpp'])
export const IDE_CHOICES = Object.freeze(['auto', ...IDE_IDS])

export const DEFAULTS = Object.freeze({
  theme: 'sakura',
  layout: 'both',
  ide: 'auto',
  showChangedRepos: true,
  pipelineUrl: '',
  monthlyBudget: 0,
})

export const CONFIG_FILE_REL = '.claude/corpfarm/config.json'

const oneOf = (allowed) => (v) => {
  if (typeof v !== 'string') return undefined
  const s = v.trim().toLowerCase()
  return allowed.includes(s) ? s : undefined
}

const bool = (v) => {
  if (typeof v === 'boolean') return v
  if (typeof v !== 'string') return undefined
  const s = v.trim().toLowerCase()
  if (['true', 'on', 'yes', '1'].includes(s)) return true
  if (['false', 'off', 'no', '0'].includes(s)) return false
  return undefined
}

const url = (v) => {
  if (typeof v !== 'string') return undefined
  const s = v.trim()
  return s === '' || /^https?:\/\/\S+$/i.test(s) ? s : undefined
}

/** Dollars a month; 0, none or off for no budget. `$1,500` is read too. */
const dollars = (v) => {
  if (typeof v === 'string' && /^\s*(none|off|-)?\s*$/i.test(v)) return 0
  const n = typeof v === 'string' ? Number(v.replace(/[$,\s]/g, '')) : v
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1e6 ? n : undefined
}

// one validator per key: returns the normalised value, or undefined when invalid
const VALIDATORS = {
  theme: oneOf(THEMES),
  layout: oneOf(LAYOUTS),
  ide: oneOf(IDE_CHOICES),
  showChangedRepos: bool,
  pipelineUrl: url,
  monthlyBudget: dollars,
}

export const CONFIG_KEYS = Object.freeze(Object.keys(VALIDATORS))

/** Normalise one value for a key; undefined when the key or value is invalid. */
export function validateValue(key, value) {
  return Object.hasOwn(VALIDATORS, key) ? VALIDATORS[key](value) : undefined
}

/** defaults ← layer1 ← layer2 …; each key is validated, bad values and unknown keys are dropped. */
export function mergeConfig(...layers) {
  const out = { ...DEFAULTS }
  for (const layer of layers) {
    if (layer === null || typeof layer !== 'object') continue
    for (const key of CONFIG_KEYS) {
      const v = validateValue(key, layer[key])
      if (v !== undefined) out[key] = v
    }
  }
  return out
}

/**
 * Apply one text setting (e.g. `/farm-settings theme neon`).
 * Returns the new config, or an error message listing what is allowed.
 */
export function applySetting(config, key, value) {
  const k = CONFIG_KEYS.find((c) => c.toLowerCase() === String(key).trim().toLowerCase())
  if (k === undefined) return { ok: false, error: `unknown setting "${key}"; use one of: ${CONFIG_KEYS.join(', ')}` }
  const v = validateValue(k, value)
  if (v === undefined) return { ok: false, error: `invalid ${k} "${value}"; ${HINTS[k]}` }
  return { ok: true, key: k, config: mergeConfig(config, { [k]: v }) }
}

const HINTS = {
  theme: `use one of: ${THEMES.join(', ')}`,
  layout: `use one of: ${LAYOUTS.join(', ')}`,
  ide: `use one of: ${IDE_CHOICES.join(', ')}`,
  showChangedRepos: 'use true or false',
  monthlyBudget: 'use dollars a month, like 100, or none',
  pipelineUrl: 'use an http(s) URL (with {repo}) or "" for none',
}

export const showsPanel = (l) => l === 'panel' || l === 'both'
export const showsBand = (l) => l === 'band' || l === 'both'
