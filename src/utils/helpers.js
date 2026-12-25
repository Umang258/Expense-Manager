import { startOfMonth, endOfMonth, format, parseISO } from 'date-fns'
import { amountsHidden } from './privacy.js'
import { decimalsOf, getMainCurrency } from './currencies.js'
import { sumAmounts } from './money.js'
import { dateKey } from './transactions.js'

export function formatCurrency(amount, currency = getMainCurrency()) {
  const decimals = decimalsOf(currency)
  const formatter = new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: Number.isInteger(Number(amount)) ? 0 : decimals,
    maximumFractionDigits: decimals,
  })
  if (amountsHidden()) return `${formatter.formatToParts(0).find((p) => p.type === 'currency').value}•••`
  return formatter.format(amount)
}

export function formatDate(dateStr) {
  if (!dateStr) return ''
  try {
    const d = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr
    return format(d, 'MMM d, yyyy')
  } catch {
    return dateStr
  }
}

export function getMonthRange(date = new Date()) {
  return {
    start: startOfMonth(date),
    end: endOfMonth(date),
  }
}

export function filterByMonth(transactions, year, month) {
  const key = `${year}-${String(month).padStart(2, '0')}`
  return transactions.filter((t) => dateKey(t).startsWith(key))
}

export function getMonthlyReport(transactions, year, month) {
  return getReport(filterByMonth(transactions, year, month))
}

// Adds up a list of transactions
export function getReport(filtered) {
  const total = (list) => sumAmounts(list.map((t) => t.amount))
  const expenses = filtered.filter((t) => t.type === 'expense')
  const totalIncome = total(filtered.filter((t) => t.type === 'income'))
  const totalExpense = total(expenses)
  const categoryTotals = {}
  for (const t of expenses) {
    const name = t.categoryName || 'Uncategorized'
    categoryTotals[name] = sumAmounts([categoryTotals[name] || 0, t.amount])
  }
  const highestSpendingCategory = Object.entries(categoryTotals).sort(
    (a, b) => b[1] - a[1]
  )[0]

  return {
    totalIncome,
    totalExpense,
    netSavings: sumAmounts([totalIncome, -totalExpense]),
    categoryTotals,
    highestSpendingCategory: highestSpendingCategory
      ? { name: highestSpendingCategory[0], amount: highestSpendingCategory[1] }
      : null,
    transactionCount: filtered.length,
  }
}
