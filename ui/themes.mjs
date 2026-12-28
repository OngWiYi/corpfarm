// Theme palette for the farm UI. Mirrors themes.json (kept for tooling; a test holds them equal).
// A sandboxed mod cannot rely on JSON imports, so the runtime reads this module.
export const themes = {
  "modern": {
    "accent": "cyan",
    "muted": "gray",
    "ok": "green",
    "warn": "yellow",
    "bad": "red",
    "icons": {
      "pending": "○",
      "running": "◐",
      "passed": "●",
      "failed": "✕",
      "gate": "◆",
      "idle": "·",
      "plan": "▸",
      "owner": "@"
    }
  },
  "playful": {
    "accent": "magenta",
    "muted": "gray",
    "ok": "green",
    "warn": "yellow",
    "bad": "red",
    "icons": {
      "pending": "⬜",
      "running": "📝",
      "passed": "✅",
      "failed": "💥",
      "gate": "🚪",
      "idle": "😴",
      "plan": "🗺️",
      "owner": "👤"
    }
  },
  "clean": {
    "accent": "white",
    "muted": "gray",
    "ok": "green",
    "warn": "yellow",
    "bad": "red",
    "icons": {
      "pending": "-",
      "running": "*",
      "passed": "+",
      "failed": "x",
      "gate": "#",
      "idle": ".",
      "plan": ">",
      "owner": "@"
    }
  },
  "neon": {
    "accent": "#ff2bd6",
    "muted": "#7a7a9a",
    "ok": "#39ff14",
    "warn": "#fff01f",
    "bad": "#ff3131",
    "icons": {
      "pending": "◇",
      "running": "◈",
      "passed": "◆",
      "failed": "✖",
      "gate": "⚡",
      "idle": "·",
      "plan": "»",
      "owner": "@"
    }
  }
}

export default themes
