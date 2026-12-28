import test from 'node:test'
import assert from 'node:assert/strict'
import { addSpend, budgetRow, monthOf, setSpent, validateValue } from '../../plugins/corpfarm/hooks/ui-kit/index.mjs'

const at = (y, m, d) => new Date(y, m - 1, d, 12).getTime()
const jan = at(2027, 1, 10)

test('chats add up, and a chat measured twice is counted once', () => {
  let l = addSpend(undefined, { id: 'a', usd: 2, startedAt: jan, now: jan })
  l = addSpend(l, { id: 'a', usd: 3, startedAt: jan, now: jan })
  l = addSpend(l, { id: 'a', usd: 3, startedAt: jan, now: jan })
  l = addSpend(l, { id: 'b', usd: 1.5, startedAt: jan, now: jan })
  assert.equal(l.total, 4.5)
  assert.equal(l.month, '2027-01')
})

test('a new month starts at zero, and a chat that crosses it adds only what is new', () => {
  const l = addSpend(undefined, { id: 'a', usd: 5, startedAt: jan, now: jan })
  const feb = addSpend(l, { id: 'a', usd: 7, startedAt: jan, now: at(2027, 2, 1) })
  assert.deepEqual([feb.month, feb.total], ['2027-02', 2])
})

test('an older chat never counted before counts from now on', () => {
  const l = addSpend(undefined, { id: 'old', usd: 40, startedAt: at(2026, 12, 3), now: jan })
  assert.equal(l.total, 0)
  assert.equal(addSpend(l, { id: 'old', usd: 41, startedAt: at(2026, 12, 3), now: jan }).total, 1)
})

test('a cleared chat starts over without taking anything back', () => {
  const l = addSpend(undefined, { id: 'a', usd: 5, startedAt: jan, now: jan })
  assert.equal(addSpend(l, { id: 'a', usd: 1, startedAt: jan, now: jan }).total, 6)
})

test('the user can correct the total, and counting goes on from there', () => {
  const l = setSpent(addSpend(undefined, { id: 'a', usd: 5, startedAt: jan, now: jan }), 42.5, jan)
  assert.equal(addSpend(l, { id: 'a', usd: 6, startedAt: jan, now: jan }).total, 43.5)
})

test('a broken ledger is an empty one', () => {
  for (const raw of [null, 'x', [], { month: '2027-01', total: 'NaN', seen: [1, null, {}] }]) {
    assert.equal(addSpend(raw, { id: 'a', usd: 1, startedAt: jan, now: jan }).total, 1)
  }
})

test('the row: what is left, over budget, and none without a budget', () => {
  assert.equal(budgetRow(0, 5), null)
  assert.equal(budgetRow(100, 25).left, 75)
  assert.match(budgetRow(100, 25).note, /about \$25\.00 of \$100 spent on this computer/)
  assert.equal(budgetRow(100, 120).left, 0)
  assert.match(budgetRow(100, 120).note, /^over by \$20\.00/)
  assert.equal(monthOf(at(2026, 12, 29)), '2026-12')
})

test('the budget reads dollars as people type them', () => {
  for (const [v, n] of [['$1,500', 1500], ['99.50', 99.5], [80, 80], ['none', 0], ['', 0], ['off', 0]]) assert.equal(validateValue('monthlyBudget', v), n)
  for (const v of ['lots', -5, '-5', null, true, 1e9]) assert.equal(validateValue('monthlyBudget', v), undefined)
})
