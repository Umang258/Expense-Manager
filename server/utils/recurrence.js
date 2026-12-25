// Days are yyyy-MM-dd strings, so the server's time zone never matters

export const FREQUENCIES = ['weekly', 'monthly', 'yearly']

export const toDay = (date) => date.toISOString().slice(0, 10)

export function isDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && toDay(date) === value
}

export function addDays(day, days) {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return toDay(date)
}

// The day of payment number n, counting from 0. Always worked out from the first
// day, so a payment on the 31st falls on Feb 28 and then goes back to Mar 31.
// Daily payments and intervals (every 2 weeks) are only offered for records on a device.
export function occurrence(startDay, frequency, count, interval = 1) {
  const n = count * interval
  if (frequency === 'daily') return addDays(startDay, n)
  if (frequency === 'weekly') return addDays(startDay, n * 7)
  const [year, month, day] = startDay.split('-').map(Number)
  const months = month - 1 + n * (frequency === 'yearly' ? 12 : 1)
  const lastDay = new Date(Date.UTC(year, months + 1, 0)).getUTCDate()
  return toDay(new Date(Date.UTC(year, months, Math.min(day, lastDay))))
}

// The next payment's day, or null once the last one has passed
export function nextDay({ startDay, endDay, frequency, added, interval }) {
  const day = occurrence(startDay, frequency, added, interval)
  return endDay && day > endDay ? null : day
}
