// /farm-settings [theme <v>] [layout <v>] [ide <v>]   (also key=value). No arguments prints the current values.
// Pure: the engine passes in the current config, the detected IDEs and the file path, and writes `next` when given.
import { LAYOUTS, THEMES, check, effectiveIde } from './config.mjs'

export function show(cfg, detected, file) {
  const eff = effectiveIde(cfg, detected)
  return [
    `Farm settings (${file})`,
    `  theme:  ${cfg.theme}   [${THEMES.join('|')}]`,
    `  layout: ${cfg.layout}   [${LAYOUTS.join('|')}]`,
    `  ide:    ${cfg.ide}${cfg.ide === 'auto' || cfg.ide !== eff ? ` -> ${eff}` : ''}   [auto|${detected.join('|')}]`,
  ].join('\n')
}

// Turns "theme neon layout=both" into pairs, or an error.
export function parse(args) {
  const toks = String(args || '').replace(/=/g, ' ').split(/\s+/).filter(Boolean)
  if (toks.length % 2) return { error: `give each setting a value, e.g. "theme neon" (got "${toks.join(' ')}")` }
  const pairs = []
  for (let i = 0; i < toks.length; i += 2) pairs.push([toks[i].toLowerCase(), toks[i + 1].toLowerCase()])
  return { pairs }
}

/**
 * Returns { ok, text, next? }. `next` is the config to save; it is only present when every value is valid.
 * ctx: { cfg, detected, file }
 */
export function run(args, { cfg, detected, file }) {
  if (!String(args || '').trim()) return { ok: true, text: show(cfg, detected, file) }
  const { pairs, error } = parse(args)
  if (error) return { ok: false, text: error }
  const errs = pairs.map(([k, v]) => check(k, v, detected)).filter(Boolean)
  if (errs.length) return { ok: false, text: errs.join('\n') + '\nNothing was changed.' }
  const next = { ...cfg }
  for (const [k, v] of pairs) next[k] = v
  return { ok: true, text: 'Saved.\n' + show(next, detected, file), next }
}
