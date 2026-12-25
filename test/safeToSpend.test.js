import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getSafeToSpend } from '../src/utils/safeToSpend.js'

const now = new Date(2026, 5, 21, 9) // 10 days left in June, counting today
const spend = (date, amount, extra) => ({ type: 'expense', date: `${date}T00:00:00.000Z`, amount, ...extra })
const safe = (transactions = [], recurring = [], budget = 10000, day = now) => getSafeToSpend({ budget, transactions, recurring: recurring.map((r) => ({ startDay: r.nextDay, ...r })), now: day })

test('shares what is left between the remaining days', () => {
  assert.deepEqual(safe([spend('2026-06-01', 4000), spend('2026-05-31', 9000), spend('2026-06-02', 500, { type: 'income' })]), {
    today: 600, fromTomorrow: 666, left: 6000, upcoming: 0, daysLeft: 10,
  })
})

test('spending today comes off today first', () => {
  const some = safe([spend('2026-06-21', 400)])
  assert.equal(some.today, 600)
  assert.equal(some.fromTomorrow, 1066)
  const tooMuch = safe([spend('2026-06-21', 1900)])
  assert.equal(tooMuch.today, 0)
  assert.equal(tooMuch.fromTomorrow, 900)
})

test('sets aside upcoming payments until the end of the month', () => {
  const recurring = [
    { type: 'expense', amount: 100, frequency: 'weekly', nextDay: '2026-06-22' }, // 22 and 29
    { type: 'expense', amount: 100, frequency: 'weekly', nextDay: '2026-06-22', endDay: '2026-06-25' }, // once
    { type: 'expense', amount: 700, frequency: 'monthly', nextDay: '2026-06-30' },
    { type: 'expense', amount: 5000, frequency: 'monthly', nextDay: '2026-07-01' },
    { type: 'expense', amount: 5000, frequency: 'yearly', nextDay: null },
    { type: 'income', amount: 5000, frequency: 'monthly', nextDay: '2026-06-25' },
  ]
  const result = safe([], recurring)
  assert.equal(result.upcoming, 1000)
  assert.equal(result.today, 900)
})

test("a recurring payment made today doesn't use up today's share", () => {
  assert.equal(safe([spend('2026-06-21', 5000, { recurring: true })]).today, 500)
})

test('over budget, and the last day of the month', () => {
  const over = safe([spend('2026-06-03', 12000)])
  assert.equal(over.today, 0)
  assert.equal(over.left, -2000)
  const last = safe([spend('2026-06-30', 1000)], [], 10000, new Date(2026, 5, 30, 23))
  assert.deepEqual([last.today, last.fromTomorrow, last.daysLeft], [9000, null, 1])
})
