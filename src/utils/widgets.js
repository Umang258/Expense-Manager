import { format, subDays } from 'date-fns'
import { formatCurrency, getMonthlyReport } from './helpers.js'
import { sumAmounts } from './money.js'
import { dateKey } from './transactions.js'

const DAYS = 16 * 7
const LEVELS = 4

// What the home screen widgets show. Amounts are ready to display, because the widgets
// can't use the app's code.
export function buildSummary(transactions, now = new Date()) {
  const day = (ago) => format(subDays(now, ago), 'yyyy-MM-dd')
  const [today, first] = [day(0), day(DAYS)]

  const spent = {}
  for (const t of transactions) {
    const date = dateKey(t)
    if (t.type === 'expense' && date >= first && date <= today) (spent[date] ??= []).push(t.amount)
  }
  const totals = Object.entries(spent).map(([date, list]) => [date, sumAmounts(list)])
  // By rank, so that one very expensive day doesn't make all others look the same
  const amounts = totals.map(([, amount]) => amount).sort((a, b) => a - b)
  const levels = Object.fromEntries(totals.map(([date, amount]) => [date, Math.ceil(((amounts.lastIndexOf(amount) + 1) / amounts.length) * LEVELS)]))

  // Days in a row with an entry that the user made. Payments added by the app don't count.
  const active = new Set(transactions.filter((t) => !t.recurring).map(dateKey))
  const start = active.has(today) ? 0 : 1
  let streak = 0
  while (active.has(day(start + streak))) streak++

  const month = getMonthlyReport(transactions, now.getFullYear(), now.getMonth() + 1)
  return {
    month: today.slice(0, 7),
    income: formatCurrency(month.totalIncome),
    expense: formatCurrency(month.totalExpense),
    zero: formatCurrency(0),
    levels,
    streak,
    lastDay: streak ? day(start) : '',
  }
}
