// Themes: palettes, icons, labels, meters (corpfarm). Pure.

const clampPct = (n) => {
  const x = Number(n)
  return Number.isFinite(x) ? Math.min(100, Math.max(0, x)) : 0
}

/** 10-cell meter: `cells` filled cells of `on`, the rest `off`. */
const meter = (on, off) => (pctLeft) => {
  const n = Math.round(clampPct(pctLeft) / 10)
  return on.repeat(n) + off.repeat(10 - n)
}

// PotatoCabbage: Sakura day and Neon night. Colours are the design system's tokens. Text cells only
// here; the pixel art is in pixels.mjs. No emoji, capitals only in labels, and a state always has a word.
const cabbage = (c) => ({
  accent: c.pink, muted: c.inkMuted, ok: c.ink, warn: c.cyan, bad: c.danger, info: c.ink,
  border: 'bold',
  design: c,
  icons: {
    repo: '■', new: '+', edit: '~', del: '-', pipeline: '»',
    cost: '$', usage: '♥', context: '✦', turns: '◆', tools: '◇', time: '◷',
    done: '✓', todo: '□', progress: '▶', stalled: 'z', blocked: '!',
    pending: '□', running: '▶', passed: '✓', failed: '!', gate: '#', idle: 'z', plan: '♥', owner: '@',
    session: '♥', view: '»', open: '»', note: '♥',
  },
  label: (s) => s,
  bar: meter('■', '□'),
  words: {
    nothingChanged: 'None yet. Files show up here when Claude changes them.',
    left: 'left',
    allDone: 'All done!',
    stalled: 'having a nap',
    openFailed: 'Oops, could not open',
    opened: 'Popped open',
  },
})

const SPECS = {
  sakura: cabbage({
    bg: '#fff4fb', surface: '#ffffff', tint: '#fbe3f3', ink: '#3b1d4a', inkMuted: '#6e4a80', pink: '#ff5fa8', purple: '#8b4dff',
    onBright: '#2a0f3a', onPurple: '#ffffff', neonPink: '#e010c8', cyan: '#007f95', cabbage: '#7fd36b', potato: '#f2c487', danger: '#c21d62',
  }),
  night: cabbage({
    bg: '#170b2b', surface: '#24123f', tint: '#2f1a52', ink: '#ffeaf8', inkMuted: '#c9a8e6', pink: '#ff6fb5', purple: '#b48cff',
    onBright: '#2a0f3a', onPurple: '#1a0b2e', neonPink: '#ff4df2', cyan: '#4ff5ff', cabbage: '#8be07a', potato: '#f2c487', danger: '#ff7a9a',
  }),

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

/** Build a theme; unknown names fall back to `sakura`. */
export function theme(name) {
  const key = Object.hasOwn(SPECS, name) ? name : 'sakura'
  const s = SPECS[key]
  const t = {
    name: key,
    accent: s.accent, muted: s.muted, ok: s.ok, warn: s.warn, bad: s.bad, info: s.info,
    border: s.border,
    /** the design system's tokens; null for the plain themes */
    design: s.design ?? null,
    icons: { ...s.icons },
    words: { ...s.words },
    label: s.label,
    bar: s.bar,
    /** colour for a "percent left" value: ok above 50, warn above 20, else bad */
    tone: (pctLeft) => {
      const p = clampPct(pctLeft)
      if (s.design) return p > 20 ? s.design.ink : s.design.danger
      return p > 50 ? t.ok : p > 20 ? t.warn : t.bad
    },
  }
  return t
}
