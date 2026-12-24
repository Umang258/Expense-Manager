import assert from 'node:assert/strict'
import { test } from 'node:test'
import { filterByMonth, formatDate, getMonthlyReport } from '../src/utils/helpers.js'

const at = (year, month, day) => new Date(year, month - 1, day, 12).toISOString()
const items = [
  { type: 'income', amount: 1000, categoryName: 'Salary', date: at(2026, 1, 1) },
  { type: 'expense', amount: 200, categoryName: 'Food', date: at(2026, 1, 15) },
  { type: 'expense', amount: 150, categoryName: 'Food', date: at(2026, 1, 31) },
  { type: 'expense', amount: 300, categoryName: 'Rent', date: at(2026, 1, 5) },
  { type: 'expense', amount: 999, categoryName: 'Rent', date: at(2026, 2, 1) },
]

test('filterByMonth keeps the first and last day of the month', () => {
  assert.equal(filterByMonth(items, 2026, 1).length, 4)
})

test('getMonthlyReport adds up one month', () => {
  assert.deepEqual(getMonthlyReport(items, 2026, 1), {
    totalIncome: 1000,
    totalExpense: 650,
    netSavings: 350,
    categoryTotals: { Food: 350, Rent: 300 },
    highestSpendingCategory: { name: 'Food', amount: 350 },
    transactionCount: 4,
  })
})

test('getMonthlyReport handles an empty month', () => {
  const report = getMonthlyReport([], 2026, 1)
  assert.equal(report.netSavings, 0)
  assert.equal(report.highestSpendingCategory, null)
})

test('formatDate', () => {
  assert.equal(formatDate(at(2026, 1, 2)), 'Jan 2, 2026')
  assert.equal(formatDate(''), '')
})
