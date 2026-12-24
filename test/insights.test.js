import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getInsights } from '../src/utils/insights.js'

const spend = (date, categoryName, amount, type = 'expense') => ({ type, categoryName, amount, date: `${date}T00:00:00.000Z` })
const now = new Date(2026, 2, 10, 12)

test('compares with the same days of last month', () => {
  const { overall, categories } = getInsights(
    [
      spend('2026-02-05', 'Food', 1000),
      spend('2026-02-20', 'Food', 9000), // later in the month, so not counted yet
      spend('2026-03-10', 'Food', 1200),
      spend('2026-02-10', 'Transport', 500),
      spend('2026-03-01', 'Transport', 300),
      spend('2026-03-01', 'Salary', 5000, 'income'),
    ],
    now
  )
  assert.deepEqual(categories, [
    { name: 'Food', percent: 20, difference: 200 },
    { name: 'Transport', percent: -40, difference: -200 },
  ])
  assert.equal(overall, null, '1500 both months, so nothing to report')
})

test('ignores small changes and categories with nothing to compare', () => {
  assert.deepEqual(getInsights([spend('2026-02-01', 'Rent', 100), spend('2026-03-01', 'Rent', 105), spend('2026-03-01', 'New', 900)], now).categories, [])
  assert.deepEqual(getInsights([], now), { overall: null, categories: [] })
})

test('handles the end of a longer month', () => {
  const { categories } = getInsights([spend('2026-02-28', 'Food', 100), spend('2026-03-31', 'Food', 200)], new Date(2026, 2, 31, 12))
  assert.equal(categories[0].percent, 100)
})
