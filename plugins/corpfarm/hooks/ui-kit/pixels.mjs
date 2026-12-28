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
