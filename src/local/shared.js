import { isDay } from '../../server/utils/recurrence.js'
import { getMainCurrency, isCurrency } from '../utils/currencies.js'
import { fromMinor, toMinor } from '../utils/money.js'

export const text = (v) => (typeof v === 'string' ? v.trim() : '')

export const fail = (message) => {
  throw new Error(message)
}

export function readAmount(value, currency) {
  const minor = toMinor(value, currency)
  return minor > 0 ? minor : fail('Amount must be positive')
}

export function readDay(value) {
  const day = String(value ?? '').slice(0, 10)
  return isDay(day) ? day : fail('A valid date is required')
}

export const find = async (db, store, id, what) => (id && (await db.get(store, id))) || fail(`${what} not found`)

export const openAccounts = (accounts) => accounts.filter((a) => !a.closed).sort((a, b) => (a.id < b.id ? -1 : 1))

// Uses the chosen account, or the oldest open one in the main currency
export async function pickAccount(db, id, currentId) {
  if (!id) return openAccounts(await db.getAll('accounts')).find((a) => !a.currency) ?? fail('Add an account first')
  const account = await find(db, 'accounts', id, 'Account')
  return account.closed && id !== currentId ? fail(`${account.name} is closed`) : account
}

// For records that only work in the main currency
export async function pickMainAccount(db, id, currentId) {
  const account = await pickAccount(db, id, currentId)
  return account.currency ? fail(`Choose an account in ${getMainCurrency()}. ${account.name} is in ${account.currency}.`) : account
}

// A category that has since been deleted can stay on a record that already uses it
export async function pickCategory(db, id, type, current) {
  const category = id && (await db.get('categories', id))
  if (category?.type === type) return { categoryId: category.id, categoryName: category.name }
  if (current && current.categoryId === id) return { categoryId: id, categoryName: current.categoryName }
  return fail('Category is required')
}

export function readRate(value) {
  const rate = Number(value)
  return rate > 0 && rate < 1e9 ? rate : fail('Enter the exchange rate')
}

export const readCurrency = (value) => (isCurrency(value) ? value : fail('Choose a currency'))

// amountMinor is always in the main currency, for reports and budgets. In an account with
// another currency, accountMinor is what the account changed by, at the given rate.
export function readMoney(account, amount, rate) {
  if (!account.currency) return { amountMinor: readAmount(amount), accountMinor: null, rate: null }
  const accountMinor = readAmount(amount, account.currency)
  const used = readRate(rate)
  const amountMinor = toMinor(fromMinor(accountMinor, account.currency) * used)
  if (!(amountMinor > 0)) fail(`This is too small to record in ${getMainCurrency()}`)
  return { amountMinor, accountMinor, rate: used }
}

export const newestFirst = (a, b) => b.day.localeCompare(a.day) || (a.id < b.id ? 1 : -1)
