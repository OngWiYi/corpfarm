'use strict'
// /farm-settings [theme <v>] [layout <v>] [ide <v>]   (also key=value). No arguments prints the current values.
const cfg = require('./config')

function show(home, detected) {
  const c = cfg.load(home)
  const eff = cfg.effectiveIde(c, detected)
  return [
    'Farm settings (' + cfg.configPath(home) + ')',
    `  theme:  ${c.theme}   [${cfg.THEMES.join('|')}]`,
    `  layout: ${c.layout}   [${cfg.LAYOUTS.join('|')}]`,
    `  ide:    ${c.ide}${c.ide === 'auto' || c.ide !== eff ? ` -> ${eff}` : ''}   [auto|${detected.join('|')}]`,
  ].join('\n')
}

// Turns "theme neon layout=both" into pairs, or an error.
function parse(args) {
  const toks = String(args || '').replace(/=/g, ' ').split(/\s+/).filter(Boolean)
  if (toks.length % 2) return { error: `give each setting a value, e.g. "theme neon" (got "${toks.join(' ')}")` }
  const pairs = []
  for (let i = 0; i < toks.length; i += 2) pairs.push([toks[i].toLowerCase(), toks[i + 1].toLowerCase()])
  return { pairs }
}

// Returns { ok, text }. Nothing is written unless every value is valid.
function run(args, { home, detected = cfg.detectIdes() } = {}) {
  if (!String(args || '').trim()) return { ok: true, text: show(home, detected) }
  const { pairs, error } = parse(args)
  if (error) return { ok: false, text: error }
  const errs = pairs.map(([k, v]) => cfg.check(k, v, detected)).filter(Boolean)
  if (errs.length) return { ok: false, text: errs.join('\n') + '\nNothing was changed.' }
  const next = cfg.load(home)
  for (const [k, v] of pairs) next[k] = v
  cfg.save(next, home)
  return { ok: true, text: 'Saved.\n' + show(home, detected) }
}

module.exports = { run, show, parse }
