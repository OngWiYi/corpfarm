'use strict'
// One panel model, drawn the same on every surface (side pane and band). Plain strings, no UI library.
const themes = require('../themes.json')

const WIDTH = 44 // the pane opens 46 columns wide; 2 go to its border
const STATES = ['pending', 'running', 'passed', 'failed']
const WORKER_STATE = { run: 'running', done: 'passed', fail: 'failed', stop: 'pending' }

const clip = (s, n) => (s.length > n ? s.slice(0, Math.max(0, n - 1)) + '…' : s)
const tone = state => (state === 'passed' ? 'ok' : state === 'failed' ? 'bad' : state === 'running' ? 'warn' : 'muted')

// state: { installed: {dreamfarm, manifestfarm}, workers: [...], plan: {title, steps:[{title, owner, state, gate}]} | null }
// Only installed plugins get a section. Returns { header, sections:[{title, rows:[{text, tone}]}] }.
function build(state, cfg, width = WIDTH) {
  const th = themes[cfg.theme] || themes.modern
  const I = th.icons
  const sections = []
  const inst = state.installed || {}

  if (inst.dreamfarm) {
    const byRole = new Map()
    for (const w of state.workers || []) byRole.set(w.role, w) // latest wins
    const rows = [...byRole.entries()].map(([role, w]) => {
      const st = WORKER_STATE[w.state] || 'pending'
      return { text: clip(`${I[st]} ${role} ${w.task || ''}`.trimEnd(), width), tone: tone(st) }
    })
    sections.push({ title: 'dreamfarm', rows: rows.length ? rows : [{ text: `${I.idle} idle`, tone: 'muted' }] })
  }

  if (inst.manifestfarm) {
    const plan = state.plan
    const rows = []
    if (!plan) rows.push({ text: `${I.idle} no plan yet`, tone: 'muted' })
    else {
      rows.push({ text: clip(`${I.plan} ${plan.title}`, width), tone: 'accent' })
      for (const s of plan.steps || []) {
        const st = STATES.includes(s.state) ? s.state : 'pending'
        rows.push({ text: clip(`${I[st]} ${s.title}`, width), tone: tone(st) })
        const gate = s.gate == null ? '' : ` ${I.gate} ${s.gate.passed ? 'pass' : 'fail'}`
        rows.push({ text: clip(`  ${I.owner}${s.owner || '?'}${gate}`, width), tone: s.gate ? (s.gate.passed ? 'ok' : 'bad') : 'muted' })
      }
    }
    sections.push({ title: 'manifestfarm', rows })
  }

  return { header: 'FARM', sections, colors: th }
}

// Flat text form: what the band prints. The side pane draws the same sections as coloured rows.
function toLines(model) {
  const out = []
  for (const s of model.sections) {
    out.push(s.title.toUpperCase())
    for (const r of s.rows) out.push(r.text)
  }
  return out.length ? out : ['no farm plugin installed']
}

module.exports = { build, toLines, WIDTH }
