import { addDays } from '../../server/utils/recurrence.js'

// Day 31 becomes the last day of a shorter month. The month may be below 1 or above 12.
function dayInMonth(year, month, day) {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return new Date(Date.UTC(year, month - 1, Math.min(day, last))).toISOString().slice(0, 10)
}

// The first matching day after the given one
function nextOn(dayOfMonth, after) {
  const [year, month] = after.split('-').map(Number)
  const day = dayInMonth(year, month, dayOfMonth)
  return day > after ? day : dayInMonth(year, month + 1, dayOfMonth)
}

function latestOn(dayOfMonth, today) {
  const [year, month] = today.split('-').map(Number)
  const day = dayInMonth(year, month, dayOfMonth)
  return day <= today ? day : dayInMonth(year, month - 1, dayOfMonth)
}

// changes: [{ day, minor }], where spending is negative and payments are positive
export function cardStatus({ openingMinor, limitMinor, statementDay, dueDay }, changes, today) {
  const total = (list) => list.reduce((sum, c) => sum + c.minor, 0)
  const outstandingMinor = Math.max(0, -(openingMinor + total(changes)))
  const status = { outstandingMinor, availableMinor: limitMinor ? limitMinor - outstandingMinor : null }
  if (!statementDay || !dueDay) return status

  const statementDate = latestOn(statementDay, today)
  const owedThen = -(openingMinor + total(changes.filter((c) => c.day <= statementDate)))
  const paidSince = total(changes.filter((c) => c.day > statementDate && c.minor > 0))
  return {
    ...status,
    statementDate,
    nextStatementDate: nextOn(statementDay, today),
    dueDate: nextOn(dueDay, statementDate),
    amountDueMinor: Math.max(0, owedThen - paidSince),
  }
}

export const isDueSoon = (day, today, days = 7) => Boolean(day) && day <= addDays(today, days)
