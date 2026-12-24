import { format } from 'date-fns'
import { api } from './api'

const running = new Map()

// Adds any recurring payments that are due. Once a day per device is enough, because
// adding a payment on any device also runs this straight away.
export function addDuePayments(userId, { force = false } = {}) {
  const today = format(new Date(), 'yyyy-MM-dd')
  const storageKey = `recurringRun:${userId}`
  if (!force && localStorage.getItem(storageKey) === today) return Promise.resolve()
  if (!running.has(userId)) {
    const run = api.recurring
      .run(today)
      .then(() => localStorage.setItem(storageKey, today))
      // The rest of the app still works, and the next page load tries again
      .catch((err) => console.error('Could not add recurring payments:', err.message))
      .finally(() => running.delete(userId))
    running.set(userId, run)
  }
  return running.get(userId)
}
