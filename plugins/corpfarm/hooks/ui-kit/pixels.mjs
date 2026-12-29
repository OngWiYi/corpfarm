// PotatoCabbage pixel art as SVG: icons (12x12), the mascot tile (22x22), meters and the checker row. Pure.
// The grids are the design system's own files, pixel for pixel. '.' is clear, 'k' is the ink outline.

const ICONS = {
  heart: ['............/..kk....kk../.kaak..kaak./kabaakkaaaak/kaaaaaaaaaak/kaaaaaaaaaak/.kaaaaaaaak./..kaaaaaak../...kaaaak.../....kaak..../.....kk...../............', { a: '#ff5fa8', b: '#ffffff' }],
  sparkle: ['.....kk...../....kaak..../....kaak..../...kabaak.../.kkaabaaakk./kaaaaaaaaaak/kaaaaaaaaaak/.kkaaaaaakk./...kaaaak.../....kaak..../....kaak..../.....kk.....', { a: '#ff5fa8', b: '#ffffff' }],
  bread: ['............/...kkkkkk.../..kaaaaaak../.kaabaabaak./.kabaabaaak./.kaaaaaaaak./.kbbbbbbbbk./.kbbbbbbbbk./.kbbbbbbbbk./.kbbbbbbbbk./.kkkkkkkkkk./............', { a: '#e7a35c', b: '#ffe2b0' }],
  timer: ['....kkkk..../.....kk...../...kkkkkk.../..kaaaaaak../.kaaakaaaak./.kaaakaaaak./.kaaakkkaak./.kaaaaaaaak./.kaaaaaaaak./..kaaaaaak../...kkkkkk.../............', { a: '#c7f5a8' }],
  code: ['............/.......a..../.......a..../...a..a.a.../..a...a..a../.a....a...a./.a...a....a./..a..a...a../...a.a..a.../....a......./....a......./............', { a: '#8b4dff' }],
  check: ['............/..........kk/.........kak/........kak./.kk....kak../kaak..kak.../.kaakkak..../..kaaak...../...kak....../....k......./............/............', { a: '#7fd36b' }],
}
const MASCOT = [
  '..aaaaaaaaaaaaaaaaaa../.abbbbbbbbbbbbbbbbbba./abbcbbbbbbbbbbbbbbbbba/abcccbbbbbbbbbbbbbbbba/abbcbbbbbddddbbbbbbbba/abbbbbbddeffeddbbbbbba/abbbbbdeffffffedbbbbba/abbbbdefgffffgfedbbbba/abbbdffffgffgffffdbbba/abbbdfgddddddddgfdbbba/abhdffdiiiiiiiidffdbha/ahbdfdiiiiiiiiiidfdhba/ahhhdiiidiiiidiiidhhha/ahhhdiiidiiiidiiidhhha/ahhhdijjidiidijjidhhha/ahhhdiiiiiddiiiiidhhha/ahhhdkiiiiiiiiiikdhhha/ahhhhdkiiiiiiiikdhlhha/ahhhhhdkkiiiikkdhlllha/ahhhhhhddddddddhhhlhha/.ahhhhhhhhhhhhhhhhhha./..aaaaaaaaaaaaaaaaaa..',
  { a: '#ff3df0', b: '#ff8cc6', c: '#35f2ff', d: '#3b1d4a', e: '#c7f5a8', f: '#7fd36b', g: '#3f9e4f', h: '#b07cff', i: '#f2c487', j: '#ff7ab8', k: '#d99a5c', l: '#ffffff' },
]

export const ICON_NAMES = Object.freeze(Object.keys(ICONS))

const svg = (w, h, body, extra = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" shape-rendering="crispEdges"${extra}>${body}</svg>`
const rect = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`

/** A grid of single-letter pixels as an SVG; each run of one colour is one rect. */
function draw(grid, colors) {
  const rows = grid.split('/')
  let body = ''
  rows.forEach((row, y) => {
    for (const m of row.matchAll(/([a-z])\1*/g)) body += rect(m.index, y, m[0].length, 1, colors[m[1]])
  })
  return svg(rows[0].length, rows.length, body)
}

export const iconSvg = (name, ink) => draw(ICONS[name][0], { ...ICONS[name][1], k: ink })
export const mascotSvg = () => draw(...MASCOT)

/** Ten notched blocks inside an ink outline. */
export function meterSvg(pct, { ink, on, off }) {
  const n = Math.round(Math.min(100, Math.max(0, Number(pct) || 0)) / 10)
  let body = rect(1, 0, 40, 5, ink) + rect(0, 1, 42, 3, ink)
  for (let i = 0; i < 10; i++) body += rect(1 + i * 4, 1, i === 9 ? 4 : 3, 3, i < n ? on : off)
  return svg(42, 5, body)
}

/** Where two colours meet: a checker row, never a gradient. */
export function checkerSvg(top, bottom) {
  let body = rect(0, 0, 400, 2, bottom)
  for (let x = 0; x < 400; x += 2) body += rect(x, 0, 1, 1, top) + rect(x + 1, 1, 1, 1, top)
  return svg(400, 2, body, ' preserveAspectRatio="xMinYMid slice"')
}

// Line icons for the plain themes (modern, clean): one stroke, one colour.
const LINES = {
  sprout: '<path d="M12 21v-9M12 12C12 8 9 6 4 6c0 4 3 6 8 6zM12 14c0-3 2-5 8-5 0 4-3 5-8 5z"/>',
  gauge: '<path d="M4 18a9 9 0 1 1 16 0M12 15l4-5"/>',
  file: '<path d="M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3 11v1h6v-1a6 6 0 0 0-3-11z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
  book: '<path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v13c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v13"/>',
  clipboard: '<rect x="6" y="5" width="12" height="16" rx="2"/><path d="M9 3h6v4H9zM9 12h6M9 16h6"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M16 16l5 5"/>',
  megaphone: '<path d="M4 10v4h3l9 5V5l-9 5zM19 9v6"/>',
  code: '<path d="M9 8l-5 4 5 4M15 8l5 4-5 4"/>',
  flask: '<path d="M10 3h4M11 3v6l-6 11h14L13 9V3M8 15h8"/>',
  layout: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9h16M10 9v11"/>',
  music: '<path d="M9 18V5l10-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="16" cy="16" r="3"/>',
  image: '<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="9" cy="9" r="1.5"/><path d="M4 17l5-5 4 4 3-3 4 4"/>',
  shield: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>',
  gate: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 12l3 3 5-6"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 1 3 3 3 6"/>',
  cup: '<path d="M5 9h11v6a5 5 0 0 1-10 0zM16 10h2a2.5 2.5 0 0 1 0 5h-2M8 3v3M12 3v3"/>',
  gamepad: '<rect x="3" y="7" width="18" height="11" rx="2"/><path d="M8 10v5M5.5 12.5h5"/><circle cx="16" cy="11.5" r="0.6"/><circle cx="17.5" cy="14" r="0.6"/>',
  ticket: '<path d="M3 8h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 8v10"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"/>',
  hammer: '<path d="M14 6l4 4-3 3-4-4zM12 11l-8 8 1.5 1.5 8-8M11 5l3-2 7 7-2 3"/>',
  run: '<circle cx="12" cy="12" r="9"/><path d="M10 8l6 4-6 4z"/>',
  done: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  fail: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
  stop: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>',
  idle: '<path d="M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
}
export const lineSvg = (name, color) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${LINES[name]}</svg>`
