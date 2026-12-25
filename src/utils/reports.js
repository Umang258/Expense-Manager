import { addDays, addMonths, differenceInCalendarDays, endOfMonth, format, parseISO, startOfMonth } from 'date-fns'
import { getReport } from './helpers.js'
import { sumAmounts } from './money.js'
import { dateKey } from './transactions.js'

const toKey = (date) => format(date, 'yyyy-MM-dd')

// The first and last day of a report. All time ends today, or later if there are later entries.
export function getPeriod(kind, date, custom, transactions) {
  const year = format(date, 'yyyy')
  if (kind === 'month') return { from: toKey(startOfMonth(date)), to: toKey(endOfMonth(date)), title: format(date, 'MMMM yyyy') }
  if (kind === 'year') return { from: `${year}-01-01`, to: `${year}-12-31`, title: year }
  if (kind === 'custom') {
    const { from, to } = custom
    const name = (day) => format(parseISO(day), 'd MMM yyyy')
    return { from, to, title: from && to ? `${name(from)} to ${name(to)}` : 'Custom dates' }
  }
  const days = transactions.map(dateKey).sort()
  const today = toKey(new Date())
  return { from: days[0] ?? today, to: days.at(-1) > today ? days.at(-1) : today, title: 'All time' }
}

export const inPeriod = (transactions, { from, to }) => transactions.filter((t) => dateKey(t) >= from && dateKey(t) <= to)

// Totals of expenses by any detail, largest first
export function groupTotals(transactions, field, emptyName) {
  const totals = new Map()
  for (const t of transactions) {
    if (t.type !== 'expense') continue
    const name = t[field] || emptyName
    totals.set(name, sumAmounts([totals.get(name) ?? 0, t.amount]))
  }
  return Object.fromEntries([...totals].sort((a, b) => b[1] - a[1]))
}

// Splits a period into days, months or years, whichever gives a readable chart
export function getTrend(transactions, { from, to }) {
  const [start, end] = [parseISO(from), parseISO(to)]
  const days = differenceInCalendarDays(end, start) + 1
  if (!(days > 0)) return []
  const [size, label, next] =
    days <= 62 ? [10, 'd MMM', (d) => addDays(d, 1)] : days <= 366 * 3 ? [7, 'MMM yy', (d) => addMonths(startOfMonth(d), 1)] : [4, 'yyyy', (d) => new Date(d.getFullYear() + 1, 0, 1)]
  const groups = new Map()
  for (const t of inPeriod(transactions, { from, to })) {
    const key = dateKey(t).slice(0, size)
    groups.set(key, [...(groups.get(key) ?? []), t])
  }
  const trend = []
  let saved = 0
  for (let d = start; d <= end; d = next(d)) {
    const { totalIncome, totalExpense, netSavings } = getReport(groups.get(toKey(d).slice(0, size)) ?? [])
    saved = sumAmounts([saved, netSavings])
    trend.push({ name: format(d, label), income: totalIncome, expense: totalExpense, saved })
  }
  return trend
}
