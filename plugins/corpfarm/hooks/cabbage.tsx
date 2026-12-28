// The PotatoCabbage pane (themes sakura and night): pixel cards on bg, one pink block, one primary button.
// Off the terminal it draws the real pixel art; on the terminal the same colours in text cells.
import type { FarmView, PixelName, Theme } from './ui-kit/index.mjs'
import { checkerSvg, farmProgress, iconSvg, mascotSvg, meterSvg, seatText } from './ui-kit/index.mjs'

export type Gauge = { key: string; label: string; left: number | null; note: string }
export type RepoRow = { key: string; name: string; files: string[]; href: string | null; onOpen: () => unknown }
export type PaneData = {
  title: string
  counters: string
  gauges: Gauge[]
  noLimit: boolean
  onBudget: () => unknown
  repos: RepoRow[] | null
  roundText: string
  view: FarmView | null
  message: string | null
  columns: number
  onTheme: () => unknown
  onSay: (text: string) => unknown
}

/** Files listed per repo before "and n more". */
const MAX_FILES = 6

const WORDS: Record<string, string> = { building: 'BUILDING', ready: 'READY', failed: 'FAILED' }

/** A badge: a filled chip with its word, never colour alone. */
function chip(E: any, t: Theme, tone: string, word: string, key?: string) {
  const { Text } = E
  const d = t.design!
  // Work going on is purple even after a failure: the failed row says so, and the farm may still fix it.
  const [bg, fg] = tone === 'ok' ? [d.cabbage, d.onBright] : word === 'failed' ? [d.danger, d.surface] : [d.purple, d.onPurple]
  return <Text key={key} backgroundColor={bg} color={fg} weight="bold">{` ${WORDS[word] ?? word.toUpperCase()} `}</Text>
}

export function cabbagePane(E: any, t: Theme, p: PaneData) {
  const { Box, Text, Button, Link, Svg } = E
  const d = t.design!
  const isArt = Svg !== undefined // the terminal has no Svg
  const icon = (name: PixelName, size = 24) => (isArt ? <Svg source={iconSvg(name, d.ink)} alt="" width={size} height={size} /> : null)
  const ink = (tone: string) => (tone === 'accent' ? d.ink : tone === 'ink' ? d.ink : (t as any)[tone])
  const glyph: Record<string, string> = { ok: t.icons.passed, bad: t.icons.failed, warn: t.icons.running, muted: t.icons.pending, accent: t.icons.plan, ink: t.icons.view }

  const checker = (key: string, top: string, bottom: string) =>
    isArt ? (
      <Svg key={key} source={checkerSvg(top, bottom)} alt="" height={8} />
    ) : (
      <Text key={key} color={top} backgroundColor={bottom} wrap="clip">{'▀▄'.repeat(Math.ceil(p.columns / 2))}</Text>
    )
  const meter = (left: number, on = left > 20 ? d.pink : d.danger) =>
    isArt ? (
      <Svg source={meterSvg(left, { ink: d.ink, on, off: d.tint })} alt={`${left}%`} width={126} height={15} />
    ) : (
      <Text color={on}>{t.bar(left)}</Text>
    )
  // A level for a gauge: plain boxes, so it never depends on a picture loading.
  const level = (left: number) =>
    isArt ? (
      <Box width="100%" height={0.5} backgroundColor={d.tint}>
        <Box width={`${Math.round(left)}%`} height={0.5} backgroundColor={left > 20 ? d.pink : d.danger} />
      </Box>
    ) : (
      meter(left)
    )
  // One card: ink outline, a tinted header strip, then the body. Cards never nest.
  const card = (key: string, name: PixelName, title: string, side: unknown, body: unknown) => (
    <Box key={key} flexDirection="column" borderStyle="bold" borderColor={d.ink} backgroundColor={d.surface}>
      <Box backgroundColor={d.tint} paddingX={1} gap={1} alignItems="center" justifyContent="space-between">
        <Box gap={1} alignItems="center" flexShrink={1}>
          {icon(name)}
          <Text color={d.ink} weight="bold" size="heading" wrap="truncate-end">{title}</Text>
        </Box>
        {side as never}
      </Box>
      <Box flexDirection="column" gap={isArt ? 1 : 0} paddingX={1} paddingY={isArt ? 1 : 0}>{body as never}</Box>
    </Box>
  )

  const v = p.view
  const farm = v !== null && card(
    'farm-card',
    v.state === 'running' ? 'timer' : v.tone === 'ok' ? 'check' : 'code',
    v.title,
    chip(E, t, v.tone, v.badge),
    [
      v.stages.length > 0 && (
        <Box key="stages" gap={2}>
          {v.stages.map(s => (
            <Text key={s.name} color={s.state === 'running' ? d.cyan : s.state === 'passed' ? d.ink : d.inkMuted} weight={s.state === 'running' ? 'bold' : 'regular'}>
              {`${t.icons[s.state]} ${s.name}`}
            </Text>
          ))}
        </Box>
      ),
      v.total > 0 && (
        <Box key="progress" gap={1} alignItems="center" flexWrap="wrap">
          {v.unit === 'step' && meter((v.done / v.total) * 100, d.pink)}
          <Text color={d.ink}>{farmProgress(v)}</Text>
          <Text color={d.cyan} mono tabular>{v.time}</Text>
        </Box>
      ),
      ...v.rows.map((r, i) => (
        <Box key={`row-${i}`} gap={1}>
          <Text color={ink(r.tone)} mono>{glyph[r.tone]}</Text>
          <Box flexShrink={1}><Text color={ink(r.tone)}>{r.text}</Text></Box>
        </Box>
      )),
      <Text key="ask" color={d.inkMuted}>{v.ask}</Text>,
      v.actions.length > 0 && (
        <Box key="actions" gap={1}>
          {v.actions.map(a => <Button key={a.key} variant="primary" onPress={() => p.onSay(a.text)}>{a.label}</Button>)}
        </Box>
      ),
    ],
  )

  // The crew: every level, who works on what and for how long. The word says the state, not only the colour.
  const seatInk = { run: d.cyan, done: d.ink, fail: d.danger, stop: d.inkMuted }
  const seatMark = { run: t.icons.running, done: t.icons.passed, fail: t.icons.failed, stop: t.icons.idle }
  const seatWord = { run: '', done: '', fail: 'failed ', stop: 'stopped ' }
  const crew = v !== null && v.levels.length > 0 && card('crew-card', 'sparkle', 'The crew', null, v.levels.map(l => (
    <Box key={l.name} flexDirection="column">
      <Text color={d.ink} weight="bold">{l.name}</Text>
      {l.seats.map((s, i) => (
        <Box key={`${s.name}-${i}`} gap={1} justifyContent="space-between">
          <Box gap={1} flexShrink={1}>
            <Text color={seatInk[s.state]} mono>{seatMark[s.state]}</Text>
            <Text color={seatInk[s.state]} weight={s.state === 'run' ? 'bold' : 'regular'} wrap="truncate-end">{seatText(s)}</Text>
          </Box>
          <Box flexShrink={0}><Text color={seatInk[s.state]} mono tabular>{seatWord[s.state] + s.time}</Text></Box>
        </Box>
      ))}
      {l.resting.length > 0 && <Text color={d.inkMuted} size="footnote">{`resting: ${l.resting.join(', ')}`}</Text>}
    </Box>
  )))

  return (
    <Box flexDirection="column" backgroundColor={d.bg}>
      <Box backgroundColor={d.pink} paddingX={1} gap={1} alignItems="center" justifyContent="space-between">
        <Box gap={1} alignItems="center">
          {isArt && <Svg source={mascotSvg()} alt="The PotatoCabbage mascot" width={44} height={44} />}
          <Text color={d.onBright} weight="bold" size="title">{p.title}</Text>
        </Box>
        <Button key="theme-flip" onPress={p.onTheme}>{t.name === 'night' ? 'Day' : 'Night'}</Button>
      </Box>
      {checker('checker', d.pink, d.bg)}
      <Box flexDirection="column" gap={1} paddingX={1} paddingY={isArt ? 1 : 0}>
        {farm}
        {crew}
        {card('session-card', 'heart', 'This chat', null, [
          ...p.gauges.map(g => (
            <Box key={g.key} flexDirection="column">
              <Box gap={1} justifyContent="space-between">
                <Text color={d.ink} weight="bold">{g.label}</Text>
                {g.left !== null && <Text color={g.left > 20 ? d.cyan : d.danger} mono tabular>{`${g.left}% left`}</Text>}
              </Box>
              {g.left !== null && level(g.left)}
              <Text color={d.inkMuted} size="footnote">{[g.left === null || g.left > 20 ? '' : 'running low', g.note].filter(Boolean).join(' · ')}</Text>
            </Box>
          )),
          p.noLimit && (
            <Box key="no-limit" flexDirection="column">
              <Text color={d.ink} weight="bold">Organization limit</Text>
              <Text color={d.inkMuted} size="footnote">Claude Code does not share it with plugins on this account.</Text>
              <Box gap={1} flexWrap="wrap" alignItems="center">
                <Button key="set-own-budget" onPress={p.onBudget}>Set a monthly budget</Button>
                <Link href="https://claude.ai/settings/usage">See your usage in Claude</Link>
              </Box>
            </Box>
          ),
          <Text key="counters" color={d.inkMuted}>{p.counters}</Text>,
        ])}
        {p.repos !== null && card('repos-card', 'bread', 'Files Claude changed', null, [
          p.repos.length === 0 && <Text key="none" color={d.inkMuted}>{t.words.nothingChanged}</Text>,
          ...p.repos.map(r => (
            <Box key={r.key} flexDirection="column">
              <Box gap={1} flexWrap="wrap" alignItems="center">
                <Button key={`${r.key}-open`} onPress={r.onOpen}>{`Open ${r.name}`}</Button>
                {r.href !== null && <Link href={r.href}>Pipeline</Link>}
              </Box>
              {r.files.slice(0, MAX_FILES).map(f => <Text key={f} color={d.ink} wrap="truncate-middle">{f}</Text>)}
              {r.files.length > MAX_FILES && <Text color={d.inkMuted}>{`and ${r.files.length - MAX_FILES} more`}</Text>}
            </Box>
          )),
          p.repos.length > 0 && <Text key="round" color={d.inkMuted}>{p.roundText}</Text>,
        ])}
        {p.message !== null && <Text key="note" color={d.ink}>{p.message}</Text>}
      </Box>
    </Box>
  )
}

export type RowData = { left: number | null; spent: string | null; columns: number }

/** The row above the prompt in the same look: one bar, chat memory left and money spent. The words are text, so they show even where a picture does not. */
export function cabbageRow(E: any, t: Theme, p: RowData) {
  const { Box, Text, Svg } = E
  const d = t.design!
  const isArt = Svg !== undefined
  const isLow = p.left !== null && p.left <= 20
  const isWide = p.columns >= 56
  const fill = isLow ? d.danger : d.pink
  const word = p.left === null ? 'shows after the first reply' : `${p.left}% left${isLow ? ', running low' : ''}`
  return (
    <Box
      key="cabbage-row"
      backgroundColor={d.surface}
      {...(isArt ? { borderStyle: 'bold', borderColor: d.ink } : {})}
      paddingX={1}
      gap={1}
      alignItems="center"
      justifyContent="space-between"
    >
      <Box gap={1} alignItems="center" flexShrink={1}>
        {isArt && <Svg source={mascotSvg()} alt="" width={22} height={22} />}
        {isWide && <Text color={d.ink} weight="bold" wrap="truncate-end">CHAT MEMORY</Text>}
        {p.left !== null && isWide && (isArt ? (
          <Box width={14} height={0.5} flexShrink={0} backgroundColor={d.tint}>
            <Box width={`${Math.round(p.left)}%`} height={0.5} backgroundColor={fill} />
          </Box>
        ) : (
          <Text color={fill}>{t.bar(p.left)}</Text>
        ))}
        <Text color={p.left === null ? d.inkMuted : isLow ? d.danger : d.cyan} weight={p.left === null ? 'regular' : 'bold'} mono={p.left !== null} tabular wrap="truncate-end">{word}</Text>
      </Box>
      {p.spent !== null && <Box flexShrink={0}><Text backgroundColor={d.pink} color={d.onBright} weight="bold" mono tabular>{` ${p.spent} spent `}</Text></Box>}
    </Box>
  )
}
