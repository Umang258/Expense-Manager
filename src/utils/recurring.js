import { occurrence } from '../../server/utils/recurrence.js'
import { sumAmounts } from './money.js'

// The days a recurring payment will still be added on, between two days
export function upcomingDays(r, from, to) {
  const days = []
  if (!r.nextDay) return days // finished or paused
  const end = r.endDay && r.endDay < to ? r.endDay : to
  for (let n = 0; ; n++) {
    const day = occurrence(r.startDay, r.frequency, n, r.interval)
    if (day > end) return days
    if (day >= r.nextDay && day >= from) days.push(day)
  }
}

// Expenses that recurring payments will still add. A categoryId limits it to one category.
export const upcomingExpenses = (recurring, from, to, categoryId = null) =>
  sumAmounts(
    recurring
      .filter((r) => r.type === 'expense' && (categoryId === null || r.categoryId === categoryId))
      .flatMap((r) => upcomingDays(r, from, to).map(() => r.amount))
  )

const UNITS = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }

export const describeSchedule = ({ frequency, interval = 1 }) =>
  interval === 1 ? `every ${UNITS[frequency]}` : `every ${interval} ${UNITS[frequency]}s`
