import test from 'node:test'
import assert from 'node:assert/strict'
import { theme, THEMES } from '../../plugins/corpfarm/hooks/ui-kit/index.mjs'

const ICONS = ['repo', 'new', 'edit', 'del', 'pipeline', 'cost', 'usage', 'context', 'turns', 'tools', 'time',
  'done', 'todo', 'progress', 'stalled', 'blocked', 'session', 'view', 'open', 'note', 'pending', 'running', 'passed', 'failed', 'gate', 'idle', 'plan', 'owner']
const WORDS = ['nothingChanged', 'left', 'allDone', 'stalled', 'openFailed', 'opened']
const HEX = /^#[0-9a-f]{6}$/
const EMOJI = /\p{Extended_Pictographic}/u
const COLOUR = /\p{Emoji_Presentation}/u

test('every theme has the full shape', () => {
  for (const n of THEMES) {
    const t = theme(n)
    assert.equal(t.name, n)
    for (const k of ['accent', 'muted', 'ok', 'warn', 'bad', 'info']) assert.match(t[k], HEX, `${n}.${k}`)
    assert.deepEqual(Object.keys(t.icons).sort(), [...ICONS].sort())
    for (const i of ICONS) assert.ok(n === 'clean' ? typeof t.icons[i] === 'string' : t.icons[i].length > 0, `${n}.icons.${i}`)
    assert.deepEqual(Object.keys(t.words).sort(), [...WORDS].sort())
    assert.ok(['round', 'single', 'double', 'bold', null].includes(t.border))
  }
})

test('themes are genuinely distinct', () => {
  const ts = THEMES.map(theme)
  assert.equal(new Set(ts.map((t) => t.accent)).size, 6)
  // sakura and night are one design by day and by night: same glyphs, other colours
  assert.equal(new Set(ts.map((t) => t.bar(50))).size, 5)
  assert.equal(new Set(ts.map((t) => t.label('go'))).size, 3) // only playful and neon change text
  assert.equal(new Set(ts.map((t) => JSON.stringify(t.icons))).size, 5)
})

test('modern: current look, block meter, plain labels', () => {
  const t = theme('modern')
  assert.equal(t.border, 'round')
  assert.equal(t.accent, '#c084fc')
  assert.equal(t.bar(64), '█'.repeat(6) + '░'.repeat(4))
  assert.equal(t.label('Session'), 'Session')
})

test('playful: emoji everywhere, sparkle labels, heart meter', () => {
  const t = theme('playful')
  for (const i of ICONS) assert.match(t.icons[i], EMOJI, `playful.${i}`)
  assert.equal(t.label('Session'), 'Session ✨')
  assert.equal(t.bar(30), '♥'.repeat(3) + '♡'.repeat(7))
  assert.match(t.words.allDone, /yay/)
})

test('clean: no emoji, no border, thin rule meter, one accent', () => {
  const t = theme('clean')
  const all = [...Object.values(t.icons), ...Object.values(t.words), t.bar(55), t.label('x')].join('')
  assert.doesNotMatch(all, COLOUR)
  assert.equal(t.bar(55), '━'.repeat(6) + '─'.repeat(4))
  assert.equal(t.border, null)
  assert.equal(t.bad, t.accent)
})

test('neon: upper-case labels, filled/empty parallelogram meter, double border', () => {
  const t = theme('neon')
  assert.equal(t.label('Session pulse'), 'SESSION PULSE')
  assert.equal(t.bar(100), '▰'.repeat(10))
  assert.equal(t.bar(0), '▱'.repeat(10))
  assert.equal(t.border, 'double')
  for (const i of ICONS) {
    const g = t.icons[i]
    // ⚡ defaults to emoji; U+FE0E forces the text (palette-coloured) form
    if (EMOJI.test(g) || COLOUR.test(g)) assert.ok(g.endsWith('︎'), `neon.${i} needs U+FE0E`)
  }
})

test('bar clamps and rounds; tone picks ok / warn / bad', () => {
  const t = theme('modern')
  const full = '█'
  const empty = '░'
  assert.equal(t.bar(-20), empty.repeat(10))
  assert.equal(t.bar(250), full.repeat(10))
  assert.equal(t.bar(NaN), empty.repeat(10))
  assert.equal(t.bar('45'), full.repeat(5) + empty.repeat(5))
  assert.equal(t.bar(44), full.repeat(4) + empty.repeat(6))
  for (const n of THEMES) assert.equal([...theme(n).bar(37)].length, 10)
  assert.equal(t.tone(51), t.ok)
  assert.equal(t.tone(50), t.warn)
  assert.equal(t.tone(21), t.warn)
  assert.equal(t.tone(20), t.bad)
  assert.equal(t.tone(undefined), t.bad)
})

test('unknown names fall back to sakura; results are independent copies', () => {
  assert.equal(theme('pink').name, 'sakura')
  assert.equal(theme(undefined).name, 'sakura')
  assert.equal(theme('__proto__').name, 'sakura')
  const a = theme('neon')
  a.icons.repo = 'X'
  assert.notEqual(theme('neon').icons.repo, 'X')
})
