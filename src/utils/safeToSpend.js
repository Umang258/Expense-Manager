import { addDays, format, getDate, getDaysInMonth, parseISO } from 'date-fns'
import { sumAmounts } from './money.js'
import { dateKey } from './transactions.js'

// Expenses that recurring payments will still add this month
function upcomingTotal(recurring, from, to) {
  let total = 0
  for (const r of recurring) {
    if (r.type !== 'expense') continue
    const end = r.endDay && r.endDay < to ? r.endDay : to
    let day = r.nextDay
    while (day && day <= end) {
      if (day >= from) total = sumAmounts([total, r.amount])
      // Monthly and yearly payments can't come twice in a month
      day = r.frequency === 'weekly' ? format(addDays(parseISO(day), 7), 'yyyy-MM-dd') : null
    }
  }
  return total
}

const wholeRupees = (amount) => Math.max(0, Math.floor(amount + 1e-6))

// Shares what is left of the monthly budget equally between today and the days that
// remain. Recurring payments are set aside first, so rent doesn't use up one day's share.
export function getSafeToSpend({ budget, transactions, recurring, now = new Date() }) {
  const today = format(now, 'yyyy-MM-dd')
  const from = format(now, 'yyyy-MM-01')
  const daysInMonth = getDaysInMonth(now)
  const to = `${today.slice(0, 8)}${daysInMonth}`
  const daysLeft = daysInMonth - getDate(now) + 1 // counting today

  let spentToday = 0
  let otherSpending = 0
  for (const t of transactions) {
    const day = dateKey(t)
    if (t.type !== 'expense' || day < from || day > to) continue
    if (day === today && !t.recurring) spentToday = sumAmounts([spentToday, t.amount])
    else otherSpending = sumAmounts([otherSpending, t.amount])
  }

  const upcoming = upcomingTotal(recurring, from, to)
  const available = sumAmounts([budget, -otherSpending, -upcoming])
  const left = sumAmounts([available, -spentToday]) // for the rest of the month
  return {
    today: left > 0 ? wholeRupees(available / daysLeft - spentToday) : 0,
    fromTomorrow: daysLeft > 1 ? wholeRupees(left / (daysLeft - 1)) : null,
    left,
    upcoming,
    daysLeft,
  }
}
