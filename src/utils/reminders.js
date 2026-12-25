import { addDays, format, getISOWeek, getISOWeekYear, parseISO, startOfISOWeek, startOfMonth, subDays, subMonths, subWeeks } from 'date-fns'
import { formatCurrency, getReport } from './helpers.js'
import { isBackupDue } from './preferences.js'
import { inPeriod } from './reports.js'
import { dateKey } from './transactions.js'

export const REMINDER_TYPES = {
  budget: 'Budget limits', bill: 'Upcoming payments', card: 'Credit card payments', lending: 'Money lent or borrowed', invoice: 'Overdue invoices',
  goal: 'Savings milestones', backup: 'Backups', streak: 'Daily streak', weekly: 'Weekly summary', monthly: 'Monthly digest',
}
const SOON = 3 // days before a payment

const key = (date) => format(date, 'yyyy-MM-dd')

// Days in a row with at least one entry, up to today or yesterday
export function getStreak(transactions, today) {
  const days = new Set(transactions.map(dateKey))
  const hasToday = days.has(today)
  let count = 0
  for (let d = hasToday ? parseISO(today) : subDays(parseISO(today), 1); days.has(key(d)); d = subDays(d, 1)) count++
  return { count, hasToday }
}

// Compares a period's spending with the one before
function compare(transactions, from, to, before) {
  const spent = getReport(inPeriod(transactions, { from, to })).totalExpense
  const earlier = getReport(inPeriod(transactions, before)).totalExpense
  const percent = earlier > 0 ? Math.round(((spent - earlier) / earlier) * 100) : null
  return `${formatCurrency(spent)} spent${percent ? `, ${Math.abs(percent)}% ${percent > 0 ? 'more' : 'less'} than before` : ''}`
}

// Everything worth telling the user today. "plain" has no names or amounts, for
// notifications that others may see. Items with elsewhere are already on the dashboard.
export function buildReminders({ transactions = [], alerts = [], recurring = [], accounts = [], people = [], goals = [], invoices = [], backup, off = [], now = new Date() }) {
  const today = key(now)
  const soon = key(addDays(now, SOON))
  const items = []
  const add = (type, id, text, plain, to, elsewhere = false) => items.push({ type, id: `${type}:${id}`, text, plain, to, elsewhere })
  const when = (day) => (day < today ? 'is late' : day === today ? 'is due today' : `is due on ${format(parseISO(day), 'd MMM')}`)

  for (const a of alerts) add('budget', `${a.id ?? a.categoryName}:${a.type}:${today.slice(0, 7)}`, `${a.categoryName}: ${Math.floor(a.percentUsed)}% of the budget is used`, 'A budget is close to its limit or over it', '/', true)
  for (const r of recurring) if (r.type !== 'income' && r.nextDay && r.nextDay <= soon) add('bill', `${r.id}:${r.nextDay}`, `${r.note || r.categoryName} ${when(r.nextDay)}: ${formatCurrency(r.amount)}`, 'A payment is due soon', '/settings', true)
  for (const a of accounts) if (a.card?.amountDue > 0 && a.card.dueDate <= soon) add('card', `${a.id}:${a.card.dueDate}`, `${a.name} ${when(a.card.dueDate)}: ${formatCurrency(a.card.amountDue, a.currency)}`, 'A card payment is due soon', '/accounts', true)
  for (const p of people) if (p.balance !== 0 && p.dueDay && p.dueDay <= soon) add('lending', `${p.id}:${p.dueDay}`, `${p.balance > 0 ? `Money from ${p.name}` : `Paying back ${p.name}`} ${when(p.dueDay)}`, 'Money lent or borrowed is due soon', '/planning', true)
  for (const i of invoices) if (!i.paidDay && i.dueDay && i.dueDay < today) add('invoice', `${i.id}:${i.dueDay}`, `Invoice ${i.number} to ${i.customer} is overdue`, 'An invoice is overdue', '/invoices')
  for (const g of goals) {
    const reached = [100, 75, 50, 25].find((p) => g.percent >= p)
    if (reached) add('goal', `${g.id}:${reached}`, reached === 100 ? `You reached your goal: ${g.name}` : `${g.name} is ${reached}% saved`, 'You reached a savings milestone', '/planning')
  }
  if (backup && transactions.length >= 5 && isBackupDue(backup.schedule, backup.last, today)) {
    add('backup', today, backup.last ? 'Your next backup is due' : "You haven't made a backup yet", 'A backup is due', '/privacy')
  }
  const streak = getStreak(transactions, today)
  if (streak.count >= 3) {
    add('streak', today, streak.hasToday ? `You've added entries ${streak.count} days in a row` : `Add something today to keep your ${streak.count}-day streak`, 'Add today\'s spending', '/')
  }
  const week = startOfISOWeek(now)
  const lastWeek = { from: key(subWeeks(week, 1)), to: key(subDays(week, 1)) }
  if (inPeriod(transactions, lastWeek).length > 0) {
    add('weekly', `${getISOWeekYear(week)}-${getISOWeek(week)}`, `Last week: ${compare(transactions, lastWeek.from, lastWeek.to, { from: key(subWeeks(week, 2)), to: key(subDays(week, 8)) })}`, 'Your weekly summary is ready', '/reports')
  }
  const month = startOfMonth(now)
  const lastMonth = subMonths(month, 1)
  const lastMonthDays = { from: key(lastMonth), to: key(subDays(month, 1)) }
  if (now.getDate() <= 7 && inPeriod(transactions, lastMonthDays).length > 0) {
    const report = getReport(inPeriod(transactions, lastMonthDays))
    add('monthly', format(lastMonth, 'yyyy-MM'), `${format(lastMonth, 'MMMM')}: ${compare(transactions, lastMonthDays.from, lastMonthDays.to, { from: key(subMonths(month, 2)), to: key(subDays(lastMonth, 1)) })}, ${formatCurrency(report.netSavings)} saved`, 'Your monthly digest is ready', '/reports')
  }
  return items.filter((i) => !off.includes(i.type))
}
