// The monthly budget: what this computer's chats spent this month, against a figure the user typed in.
// An estimate: Claude Code prices each chat, other computers are not seen. Pure.

const KEEP = 200 // chats remembered, so a resumed one is not counted twice

/** Calendar month of a time in ms, `2027-01`, in the machine's own time zone. */
export function monthOf(ms) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

const amount = (n) => (Number.isFinite(n) && n > 0 ? n : 0)

/** The ledger as stored, or an empty one; a new month starts at zero and keeps what each chat had cost. */
export function openLedger(raw, month) {
  const l = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const seen = Array.isArray(l.seen) ? l.seen.filter((s) => typeof s?.id === 'string' && Number.isFinite(s.usd)) : []
  return { month, total: l.month === month ? amount(l.total) : 0, seen }
}

/**
 * Adds what a chat cost since it was last counted. A chat never counted before counts whole when it
 * began this month; an older one counts from now. A cost that went down is a cleared chat, starting over.
 */
export function addSpend(raw, { id, usd, startedAt, now }) {
  const month = monthOf(now)
  const l = openLedger(raw, month)
  const cost = amount(usd)
  const known = l.seen.find((s) => s.id === id)
  const before = known !== undefined ? (cost < known.usd ? 0 : known.usd) : monthOf(startedAt) === month ? 0 : cost
  return { month, total: l.total + cost - before, seen: [...l.seen.filter((s) => s.id !== id), { id, usd: cost }].slice(-KEEP) }
}

/** The user's own figure for the month so far, such as the one on Claude's usage page. */
export const setSpent = (raw, usd, now) => ({ ...openLedger(raw, monthOf(now)), total: amount(usd) })

/** The bar's figures; null when no budget is set. */
export function budgetRow(budget, total) {
  if (!(budget > 0)) return null
  const over = total - budget
  return {
    left: Math.max(0, Math.round(100 - (total / budget) * 100)),
    note: `${over > 0 ? `over by $${over.toFixed(2)}, ` : ''}about $${total.toFixed(2)} of $${budget} spent on this computer, starts over on the 1st`,
  }
}
