import {
  startOfMonth,
  endOfMonth,
  format,
  parseISO,
  isWithinInterval,
  subMonths,
} from 'date-fns'

export function formatCurrency(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount)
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
  const targetDate = new Date(year, month - 1)
  const { start, end } = getMonthRange(targetDate)
  return transactions.filter((t) => {
    const d = typeof t.date === 'string' ? parseISO(t.date) : t.date?.toDate?.() ?? new Date(t.date)
    return isWithinInterval(d, { start, end })
  })
}

export function getMonthlyReport(transactions, year, month) {
  const filtered = filterByMonth(transactions, year, month)
  const totalIncome = filtered
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + (Number(t.amount) || 0), 0)
  const totalExpense = filtered
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + (Number(t.amount) || 0), 0)
  const categoryTotals = {}
  filtered
    .filter((t) => t.type === 'expense')
    .forEach((t) => {
      const name = t.categoryName || 'Uncategorized'
      categoryTotals[name] = (categoryTotals[name] || 0) + (Number(t.amount) || 0)
    })
  const highestSpendingCategory = Object.entries(categoryTotals).sort(
    (a, b) => b[1] - a[1]
  )[0]

  return {
    totalIncome,
    totalExpense,
    netSavings: totalIncome - totalExpense,
    categoryTotals,
    highestSpendingCategory: highestSpendingCategory
      ? { name: highestSpendingCategory[0], amount: highestSpendingCategory[1] }
      : null,
    transactionCount: filtered.length,
  }
}
