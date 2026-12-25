import { isDay } from '../../server/utils/recurrence.js'
import { toMinor } from '../utils/money.js'

export const text = (v) => (typeof v === 'string' ? v.trim() : '')

export const fail = (message) => {
  throw new Error(message)
}

export function readAmount(value) {
  const minor = toMinor(value)
  return minor > 0 ? minor : fail('Amount must be positive')
}

export function readDay(value) {
  const day = String(value ?? '').slice(0, 10)
  return isDay(day) ? day : fail('A valid date is required')
}

export const find = async (db, store, id, what) => (id && (await db.get(store, id))) || fail(`${what} not found`)

export const openAccounts = (accounts) => accounts.filter((a) => !a.closed).sort((a, b) => (a.id < b.id ? -1 : 1))

// Uses the chosen account, or the oldest open one
export async function pickAccount(db, id, currentId) {
  if (!id) return openAccounts(await db.getAll('accounts'))[0] ?? fail('Add an account first')
  const account = await find(db, 'accounts', id, 'Account')
  return account.closed && id !== currentId ? fail(`${account.name} is closed`) : account
}

export const newestFirst = (a, b) => b.day.localeCompare(a.day) || (a.id < b.id ? 1 : -1)
