import assert from 'node:assert/strict'
import { test } from 'node:test'

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
const { buildSummary } = await import('../src/utils/widgets.js')

const now = new Date(2026, 11, 26, 10)
const spend = (date, amount, more) => ({ type: 'expense', date, amount, categoryName: 'Food', ...more })

test('widgets show this month, ready to display', () => {
  const s = buildSummary([spend('2026-12-01', 0.1), spend('2026-12-02', 0.2), spend('2026-11-30', 99), { type: 'income', date: '2026-12-05', amount: 50000 }], now)
  assert.deepEqual([s.month, s.income, s.expense, s.zero], ['2026-12', '₹50,000', '₹0.30', '₹0'])
})

test('spending levels go by rank, and leave out old and future days', () => {
  const s = buildSummary([spend('2026-12-01', 10), spend('2026-12-02', 20), spend('2026-12-03', 30), spend('2026-12-04', 90000), spend('2026-12-05', 10), spend('2026-08-01', 5), spend('2026-12-27', 5)], now)
  assert.deepEqual(s.levels, { '2026-12-01': 2, '2026-12-02': 3, '2026-12-03': 4, '2026-12-04': 4, '2026-12-05': 2 })
})

test('a streak counts days with an entry the user made', () => {
  const streak = (...list) => { const s = buildSummary(list, now); return [s.streak, s.lastDay] }
  assert.deepEqual(streak(), [0, ''])
  assert.deepEqual(streak(spend('2026-12-26', 1), spend('2026-12-26', 2), spend('2026-12-25', 1), spend('2026-12-23', 1)), [2, '2026-12-26'])
  // Today isn't over yet
  assert.deepEqual(streak(spend('2026-12-25', 1), spend('2026-12-24', 1)), [2, '2026-12-25'])
  assert.deepEqual(streak(spend('2026-12-24', 1)), [0, ''])
  assert.deepEqual(streak(spend('2026-12-26', 1, { recurring: true }), spend('2026-12-25', 1)), [1, '2026-12-25'])
})
