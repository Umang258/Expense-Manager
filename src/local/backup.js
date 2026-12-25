import { FREQUENCIES, isDay, occurrence } from '../../server/utils/recurrence.js'
import { toMinor } from '../utils/money.js'
import { ACCOUNT_TYPES } from './api.js'
import { newId, STORES, transact, VERSION } from './db.js'

// Backup files are JSON. A checksum finds damaged files, and a password encrypts them.

const APP = 'expense-manager'
const ITERATIONS = 600000 // makes guessing the password slow

const encode = (value) => new TextEncoder().encode(value)
const toBase64 = (buffer) => {
  let binary = ''
  for (const byte of new Uint8Array(buffer)) binary += String.fromCharCode(byte)
  return btoa(binary)
}
const fromBase64 = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0))

export const readAll = () =>
  transact(STORES, 'readonly', async (db) => {
    const data = {}
    for (const store of STORES) data[store] = await db.getAll(store)
    return data
  })

// Swaps everything in one step. If it fails, what was there before stays.
export function replaceAll(data) {
  check(data)
  return transact(STORES, 'readwrite', async (db) => {
    for (const store of STORES) {
      await db.clear(store)
      for (const item of data[store]) await db.put(store, item)
    }
  })
}

const isText = (v) => typeof v === 'string'
const isPositive = (v) => Number.isSafeInteger(v) && v > 0

// Refuses data that would break the app or give wrong balances
export function check(data) {
  const bad = (what) => {
    throw new Error(`This backup can't be used: ${what}. Nothing was changed.`)
  }
  for (const store of STORES) {
    if (!Array.isArray(data?.[store])) bad(`${store} are missing`)
    const ids = data[store].map((item) => item?.id)
    if (!ids.every((id) => isText(id) && id) || new Set(ids).size !== ids.length) bad(`${store} have wrong ids`)
  }
  const all = (store, test) => data[store].every(test) || bad(`some ${store} are damaged`)
  const accountIds = new Set(data.accounts.map((a) => a.id))
  const isMoneyIn = (v) => v === 'income' || v === 'expense'

  if (!data.accounts.some((a) => a.closed === false)) bad('it has no open account')
  all('accounts', (a) => isText(a.name) && a.name && ACCOUNT_TYPES.includes(a.type) && Number.isSafeInteger(a.openingMinor) && typeof a.closed === 'boolean')
  all('categories', (c) => isText(c.name) && c.name && isMoneyIn(c.type))
  all('budgets', (b) => (b.categoryId === null || isText(b.categoryId)) && isText(b.categoryName) && /^\d{4}-\d{2}$/.test(b.month) && isPositive(b.amountMinor))
  all('recurring', (r) =>
    isMoneyIn(r.type) && isPositive(r.amountMinor) && accountIds.has(r.accountId) && isText(r.categoryId) && isText(r.categoryName) &&
    FREQUENCIES.includes(r.frequency) && isDay(r.startDay) && (r.endDay === '' || isDay(r.endDay)) && Number.isSafeInteger(r.added) && r.added >= 0)
  all('transactions', (t) => {
    if (!isDay(t.day) || !accountIds.has(t.accountId)) return false
    if (t.type === 'transfer') return isPositive(t.amountMinor) && accountIds.has(t.toAccountId) && t.toAccountId !== t.accountId
    if (t.type === 'adjustment') return Number.isSafeInteger(t.amountMinor)
    return isMoneyIn(t.type) && isPositive(t.amountMinor) && isText(t.categoryId) && isText(t.categoryName)
  })
}

async function makeKey(password, salt, iterations) {
  const material = await crypto.subtle.importKey('raw', encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

const checksum = async (value) => toBase64(await crypto.subtle.digest('SHA-256', encode(value)))

export async function createBackup(password = '') {
  const data = JSON.stringify(await readAll())
  const file = { app: APP, version: VERSION, createdAt: new Date().toISOString() }
  if (!password) return JSON.stringify({ ...file, checksum: await checksum(data), data })
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await makeKey(password, salt, ITERATIONS)
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encode(data))
  return JSON.stringify({ ...file, iterations: ITERATIONS, salt: toBase64(salt), iv: toBase64(iv), encrypted: toBase64(encrypted) })
}

// Reads a backup file without changing anything. An encrypted file read without a
// password returns { locked: true }.
export async function openBackup(contents, password = '') {
  let file
  try {
    file = JSON.parse(contents)
  } catch {
    throw new Error('This file is damaged, or is not a backup from this app.')
  }
  if (file?.app !== APP || !Number.isInteger(file.version)) throw new Error('This is not a backup from this app.')
  if (file.version > VERSION) throw new Error('This backup is from a newer version of the app. Reload the app to update it, then try again.')

  let json = file.data
  if (file.encrypted) {
    if (!password) return { locked: true }
    if (!(file.iterations > 0 && file.iterations <= 5000000)) throw new Error('This backup file is damaged.')
    try {
      const key = await makeKey(password, fromBase64(file.salt), file.iterations)
      json = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(file.iv) }, key, fromBase64(file.encrypted)))
    } catch {
      throw new Error('Wrong password, or the file is damaged.')
    }
  } else if (!isText(json) || (await checksum(json)) !== file.checksum) {
    throw new Error('This backup file is damaged. Nothing was changed.')
  }
  const data = JSON.parse(json)
  check(data)
  return { data, createdAt: file.createdAt }
}

// Turns what the server returns for an online account into on-device records
export function fromOnlineAccount({ categories, transactions, budgets, recurring, month }) {
  const account = { id: newId(), name: 'Main account', type: 'bank', openingMinor: 0, closed: false }
  const common = (item) => ({
    id: item.id,
    type: item.type,
    amountMinor: toMinor(item.amount),
    accountId: account.id,
    categoryId: item.categoryId,
    categoryName: item.categoryName,
    note: item.note || '',
    paymentMethod: item.paymentMethod || '',
  })
  return {
    accounts: [account],
    categories: categories.map(({ id, name, type }) => ({ id, name, type })),
    transactions: transactions.map((t) => ({
      ...common(t),
      day: String(t.date).slice(0, 10),
      merchant: '',
      ...(t.recurring && { recurringKey: `online:${t.id}` }),
    })),
    budgets: budgets.map((b) => ({
      id: `${b.categoryId ?? 'overall'}:${month}`, month, categoryId: b.categoryId, categoryName: b.categoryName, amountMinor: toMinor(b.amount),
    })),
    recurring: recurring.map((r) => {
      // The server doesn't say how many payments it has added, so count up to the next one
      let added = 0
      const isAdded = (day) => (r.nextDay ? day < r.nextDay : day <= r.endDay)
      while (isAdded(occurrence(r.startDay, r.frequency, added))) added++
      return { ...common(r), frequency: r.frequency, startDay: r.startDay, endDay: r.endDay || '', added }
    }),
  }
}
