import assert from 'node:assert/strict'
import { test } from 'node:test'
import { filterTransactions, getDateRange, toCsv } from '../src/utils/transactions.js'

const items = [
  { id: 1, type: 'income', amount: 50000, categoryId: 's', categoryName: 'Salary', note: '', paymentMethod: '', date: '2026-01-01T00:00:00.000Z' },
  { id: 2, type: 'expense', amount: 250.5, categoryId: 'f', categoryName: 'Food', note: 'Lunch with Asha', paymentMethod: 'UPI', date: '2026-01-15T00:00:00.000Z' },
  { id: 3, type: 'expense', amount: 90, categoryId: 't', categoryName: 'Transport', note: 'Auto to lunch', paymentMethod: 'Cash', date: '2026-01-31T00:00:00.000Z' },
]
const ids = (filters) => filterTransactions(items, filters).map((t) => t.id)

test('search covers notes, categories, payment methods and amounts', () => {
  assert.deepEqual(ids({ search: 'LUNCH' }), [2, 3])
  assert.deepEqual(ids({ search: 'lunch upi' }), [2], 'every word must match')
  assert.deepEqual(ids({ search: 'salary' }), [1])
  assert.deepEqual(ids({ search: '250.5' }), [2])
  assert.deepEqual(ids({ search: '  ' }), [1, 2, 3])
  assert.deepEqual(ids({ search: 'nothing' }), [])
})

test('dates include the first and last day, and either end can be open', () => {
  assert.deepEqual(ids({ from: '2026-01-01', to: '2026-01-15' }), [1, 2])
  assert.deepEqual(ids({ from: '2026-01-31' }), [3])
  assert.deepEqual(ids({ to: '2026-01-01' }), [1])
})

test('filters combine', () => {
  assert.deepEqual(ids({ type: 'expense', categoryId: 'f', search: 'lunch', from: '2026-01-02' }), [2])
})

test('date presets', () => {
  const now = new Date(2026, 2, 5, 1)
  assert.deepEqual(getDateRange('week', {}, now), { from: '2026-02-27', to: '2026-03-05' })
  assert.deepEqual(getDateRange('month', {}, now), { from: '2026-03-01', to: '2026-03-31' })
  assert.deepEqual(getDateRange('quarter', {}, now), { from: '2026-01-01', to: '2026-03-31' })
  assert.deepEqual(getDateRange('custom', { from: '2026-01-02' }, now), { from: '2026-01-02', to: '' })
  assert.deepEqual(getDateRange('', {}, now), { from: '', to: '' })
})

test('CSV keeps special text intact and blocks formulas', () => {
  const row = (note) => toCsv([{ ...items[1], note }]).split('\r\n').slice(1).join('\r\n')
  assert.equal(toCsv([]), 'Date,Type,Category,Amount,Payment Method,Note')
  assert.equal(row('Tea, "special"'), '2026-01-15,Expense,Food,250.5,UPI,"Tea, ""special"""')
  assert.equal(row('दोपहर का खाना'), '2026-01-15,Expense,Food,250.5,UPI,दोपहर का खाना')
  assert.equal(row('=1+1'), "2026-01-15,Expense,Food,250.5,UPI,'=1+1")
  assert.equal(row('two\nlines'), '2026-01-15,Expense,Food,250.5,UPI,"two\nlines"')
})
