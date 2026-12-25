import { format, subMonths } from 'date-fns'
import { sumAmounts } from './money.js'
import { dateKey } from './transactions.js'

const MIN_CHANGE = 10 // percent

function spending(transactions, from, to) {
  const byCategory = {}
  let total = 0
  for (const t of transactions) {
    const day = dateKey(t)
    if (t.type !== 'expense' || day < from || day > to) continue
    const name = t.categoryName || 'Uncategorized'
    byCategory[name] = sumAmounts([byCategory[name] || 0, t.amount])
    total = sumAmounts([total, t.amount])
  }
  return { byCategory, total }
}

// Compares this month so far with the same days of last month, because comparing
// with the whole of last month would make every new month look cheap
export function getInsights(transactions, now = new Date()) {
  const lastMonth = subMonths(now, 1) // Mar 31 becomes Feb 28
  const period = (date) => [format(date, 'yyyy-MM-01'), format(date, 'yyyy-MM-dd')]
  const current = spending(transactions, ...period(now))
  const previous = spending(transactions, ...period(lastMonth))

  const compare = (name, amount, before) => {
    if (!before) return null
    const percent = Math.round(((amount - before) / before) * 100)
    return Math.abs(percent) < MIN_CHANGE ? null : { name, percent, difference: sumAmounts([amount, -before]) }
  }

  const categories = Object.entries(previous.byCategory)
    .map(([name, before]) => compare(name, current.byCategory[name] || 0, before))
    .filter(Boolean)
    .sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference))
    .slice(0, 3)

  return { overall: compare(null, current.total, previous.total), categories }
}
