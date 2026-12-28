// Themes: palettes, icons, labels, meters (farmpulse). Pure.

const clampPct = (n) => {
  const x = Number(n)
  return Number.isFinite(x) ? Math.min(100, Math.max(0, x)) : 0
}

/** 10-cell meter: `cells` filled cells of `on`, the rest `off`. */
const meter = (on, off) => (pctLeft) => {
  const n = Math.round(clampPct(pctLeft) / 10)
  return on.repeat(n) + off.repeat(10 - n)
}

const SPECS = {
  // the current look: tidy, a few emoji where they carry meaning, geometric glyphs elsewhere
  modern: {
    accent: '#c084fc', muted: '#94a3b8', ok: '#4ade80', warn: '#fbbf24', bad: '#f87171', info: '#38bdf8',
    border: 'round',
    icons: {
      repo: '📦', new: '+', edit: '~', del: '−', pipeline: '🚀',
      cost: '💰', usage: '🔋', context: '🧠', turns: '↻', tools: '⚙', time: '⏱',
      done: '✓', todo: '○', progress: '◐', stalled: '◌', blocked: '⊘',
      pending: '○', running: '◐', passed: '●', failed: '✕', gate: '◆', idle: '·', plan: '▸', owner: '@',
      session: '◆', view: '›', open: '↗', note: '💬',
    },
    label: (s) => s,
    bar: meter('█', '░'),
    words: {
      nothingChanged: 'nothing changed yet',
      left: 'left',
      allDone: 'all done',
      stalled: 'stalled',
      openFailed: 'could not open',
      opened: 'opened',
    },
  },

  // cute and friendly: emoji everywhere, pastel colours, hearts for meters
  playful: {
    accent: '#ff8fc7', muted: '#c3b1e1', ok: '#7ee0a1', warn: '#ffd166', bad: '#ff7b8a', info: '#8ecbff',
    border: 'round',
    icons: {
      repo: '🏡', new: '🐣', edit: '🖍️', del: '🧹', pipeline: '🚀',
      cost: '🍩', usage: '🧃', context: '🎈', turns: '🎠', tools: '🧸', time: '⏰',
      done: '🌈', todo: '🌱', progress: '🐢', stalled: '😴', blocked: '🙈',
      pending: '⬜', running: '📝', passed: '✅', failed: '💥', gate: '🚪', idle: '😴', plan: '🗺️', owner: '👤',
      session: '🦄', view: '👀', open: '🎁', note: '💌',
    },
    label: (s) => `${s} ✨`,
    bar: meter('♥', '♡'),
    words: {
      nothingChanged: 'all quiet here, go make something!',
      left: 'left to play with',
      allDone: 'yay, all done!',
      stalled: 'taking a nap',
      openFailed: 'oops, could not open that',
      opened: 'ta-da, opened',
    },
  },

  // no emoji, no border, no bracket meters: grey text with one blue accent and thin rules
  clean: {
    accent: '#60a5fa', muted: '#6b7280', ok: '#9ca3af', warn: '#93c5fd', bad: '#60a5fa', info: '#9ca3af',
    border: null,
    icons: {
      repo: '', new: '+', edit: '~', del: '-', pipeline: '↗',
      cost: '$', usage: '', context: '', turns: '', tools: '', time: '',
      done: '✓', todo: '·', progress: '›', stalled: 'z', blocked: '!',
      pending: '-', running: '*', passed: '+', failed: 'x', gate: '#', idle: '.', plan: '>', owner: '@',
      session: '@', view: '', open: '↗', note: '–',
    },
    label: (s) => s,
    bar: meter('━', '─'),
    words: {
      nothingChanged: 'no changes',
      left: 'left',
      allDone: 'done',
      stalled: 'stalled',
      openFailed: 'open failed',
      opened: 'opened',
    },
  },

  // vivid magenta / cyan / lime on dark, ▰▱ meters, double borders, SHOUTY labels
  neon: {
    accent: '#ff2bd6', muted: '#7a5cff', ok: '#39ff14', warn: '#ffe600', bad: '#ff3864', info: '#00f0ff',
    border: 'double',
    icons: {
      repo: '◈', new: '✚︎', edit: '✎︎', del: '✖︎', pipeline: '⟡',
      cost: '◆', usage: '⚡︎', context: '⌖', turns: '⟳', tools: '⚙︎', time: '⌁',
      done: '◉', todo: '◯', progress: '◑', stalled: '◌', blocked: '⊘',
      pending: '◇', running: '◈', passed: '◆', failed: '✖︎', gate: '◬', idle: '·', plan: '»', owner: '@',
      session: '✦︎', view: '»', open: '⇱', note: '✧︎',
    },
    label: (s) => s.toUpperCase(),
    bar: meter('▰', '▱'),
    words: {
      nothingChanged: 'no signal yet',
      left: 'left',
      allDone: 'all systems go',
      stalled: 'signal lost',
      openFailed: 'launch failed',
      opened: 'launched',
    },
  },
}

/** Build a theme; unknown names fall back to `modern`. */
export function theme(name) {
  const key = Object.hasOwn(SPECS, name) ? name : 'modern'
  const s = SPECS[key]
  const t = {
    name: key,
    accent: s.accent, muted: s.muted, ok: s.ok, warn: s.warn, bad: s.bad, info: s.info,
    border: s.border,
    icons: { ...s.icons },
    words: { ...s.words },
    label: s.label,
    bar: s.bar,
    /** colour for a "percent left" value: ok above 50, warn above 20, else bad */
    tone: (pctLeft) => {
      const p = clampPct(pctLeft)
      return p > 50 ? t.ok : p > 20 ? t.warn : t.bad
    },
  }
  return t
}
