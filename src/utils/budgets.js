import { differenceInCalendarDays, endOfMonth, endOfYear, format, startOfMonth, startOfYear } from 'date-fns'
import { sumAmounts } from './money.js'
import { upcomingExpenses } from './recurring.js'
import { dateKey } from './transactions.js'

const LEVELS = [
  { from: 100, label: 'Limit reached', color: 'expense' },
  { from: 90, label: 'Almost used up', color: 'expense' },
  { from: 75, label: 'Getting close', color: 'warning' },
  { from: 50, label: 'Half used', color: 'secondary' },
]

export const budgetLevel = (percentUsed) => LEVELS.find((l) => percentUsed >= l.from) ?? { from: 0, label: '', color: 'primary' }

// Expected spending by the end of the budget's month or year. Everyday spending continues
// at the same pace, and recurring payments are counted on the days they are due. Returns
// null early on, when a few days say too little.
export function getForecast({ budget, transactions, recurring, now = new Date() }) {
  const yearly = budget.period === 'year'
  const start = yearly ? startOfYear(now) : startOfMonth(now)
  const end = yearly ? endOfYear(now) : endOfMonth(now)
  const elapsed = differenceInCalendarDays(now, start) + 1
  const length = differenceInCalendarDays(end, start) + 1
  if (elapsed < (yearly ? 30 : 5)) return null

  const [from, today, to] = [start, now, end].map((d) => format(d, 'yyyy-MM-dd'))
  const everyday = []
  const fixed = []
  for (const t of transactions) {
    const day = dateKey(t)
    if (t.type !== 'expense' || day < from || day > to) continue
    if (budget.categoryId !== null && t.categoryId !== budget.categoryId) continue
    if (t.recurring || day > today) fixed.push(t.amount)
    else everyday.push(t.amount)
  }
  const pace = (sumAmounts(everyday) / elapsed) * length
  return Math.round(pace + sumAmounts(fixed) + upcomingExpenses(recurring, from, to, budget.categoryId))
}
