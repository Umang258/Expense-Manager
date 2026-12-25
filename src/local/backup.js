import { isDay, occurrence } from '../../server/utils/recurrence.js'
import { DEFAULT_CURRENCY, isCurrency } from '../utils/currencies.js'
import { toMinor } from '../utils/money.js'
import { readPreferences, restorePreferences } from '../utils/preferences.js'
import { mergeRecords } from './merge.js'
import { ACCOUNT_TYPES, LOCAL_FREQUENCIES } from './api.js'
import { getReceipt, newId, putReceipt, receiptIds, removeReceipts, STORES, transactAll, VERSION } from './db.js'

// Backup files are JSON. A checksum finds damaged files, and a password encrypts them.

const APP = 'expense-manager'
const ITERATIONS = 600000 // makes guessing the password slow

// Brings data from an older backup up to date, one version at a time. Keep in step with
// the database upgrades in db.js.
const UPGRADES = [
  (data) => ({ ...data, goals: [], goalEntries: [], people: [] }), // version 1 to 2
  (data) => data, // version 2 to 3 only changed how records are encrypted on the device
  (data) => ({ ...data, profiles: [], places: [], receipts: [] }), // version 3 to 4
  (data) => ({ ...data, invoices: [] }), // version 4 to 5
  (data) => data, // version 5 to 6 only added settings that aren't in backups
]

const encode = (value) => new TextEncoder().encode(value)
const toBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer)
  const parts = []
  for (let i = 0; i < bytes.length; i += 32768) parts.push(String.fromCharCode(...bytes.subarray(i, i + 32768)))
  return btoa(parts.join(''))
}
const fromBase64 = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0))

// All records of all profiles, without receipt photos
export const readAll = () =>
  transactAll(STORES, 'readonly', async (db) => {
    const data = {}
    for (const store of STORES) data[store] = await db.getAll(store)
    return data
  })

// Swaps everything in one step. If it fails, what was there before stays.
export async function replaceAll(data) {
  check(data)
  const receipts = data.receipts ?? []
  // Photos go first and old ones are removed last. If this stops part way, the records
  // are still either all old or all new.
  for (const r of receipts) await putReceipt({ ...r, data: fromBase64(r.data).buffer })
  await transactAll(STORES, 'readwrite', async (db) => {
    for (const store of STORES) {
      await db.clear(store)
      for (const item of data[store]) await db.put(store, item)
    }
  })
  const kept = new Set(receipts.map((r) => r.id))
  await removeReceipts((await receiptIds()).filter((id) => !kept.has(id)))
  restorePreferences(data.preferences)
}

// Adds a backup to what is on this device, in one step. Returns how many entries are new.
export async function mergeAll(data) {
  check(data)
  const present = new Set(await receiptIds())
  for (const r of data.receipts ?? []) if (!present.has(r.id)) await putReceipt({ ...r, data: fromBase64(r.data).buffer })
  return transactAll(STORES, 'readwrite', async (db) => {
    const mine = {}
    for (const store of STORES) mine[store] = await db.getAll(store)
    const merged = mergeRecords(mine, data)
    check(merged.data)
    for (const store of STORES) {
      const old = new Map(mine[store].map((r) => [r.id, r]))
      for (const record of merged.data[store]) if (old.get(record.id) !== record) await db.put(store, record)
    }
    return merged.added
  })
}

async function readReceipts() {
  const receipts = []
  for (const id of await receiptIds()) {
    const { data, ...receipt } = await getReceipt(id)
    receipts.push({ ...receipt, data: toBase64(data) })
  }
  return receipts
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
  const currencies = new Map(data.accounts.map((a) => [a.id, a.currency]))
  const personIds = new Set(data.people.map((p) => p.id))
  const goalIds = new Set(data.goals.map((g) => g.id))
  const isMoneyIn = (v) => v === 'income' || v === 'expense'

  if (!data.accounts.some((a) => a.closed === false)) bad('it has no open account')
  const isOptional = (v, test) => v === undefined || v === null || test(v)
  const isDayOfMonth = (v) => Number.isInteger(v) && v >= 1 && v <= 31
  all('accounts', (a) =>
    isText(a.name) && a.name && ACCOUNT_TYPES.includes(a.type) && Number.isSafeInteger(a.openingMinor) && typeof a.closed === 'boolean' && isOptional(a.currency, isCurrency) &&
    isOptional(a.limitMinor, isPositive) && isOptional(a.statementDay, isDayOfMonth) && isOptional(a.dueDay, isDayOfMonth))
  const isRate = (v) => typeof v === 'number' && v > 0
  all('profiles', (p) => isText(p.name) && p.name && isOptional(p.currency, isCurrency) && Object.values(p.rates ?? {}).every(isRate))
  all('invoices', (i) =>
    isText(i.number) && isText(i.customer) && isDay(i.issueDay) && (i.dueDay === '' || isDay(i.dueDay)) && (i.paidDay === '' || isDay(i.paidDay)) &&
    Array.isArray(i.lines) && i.lines.every((l) => isText(l.description) && l.quantity > 0 && Number.isSafeInteger(l.priceMinor) && l.priceMinor >= 0))
  all('places', (p) => isText(p.name) && p.name && isText(p.location))
  const isPhoto = (r) => isText(r?.id) && /^image\/(webp|jpeg|png)$/.test(r.type) && isText(r.data) && /^[A-Za-z0-9+/]+=*$/.test(r.data)
  if (data.receipts !== undefined && !(Array.isArray(data.receipts) && data.receipts.every(isPhoto))) bad('some receipts are damaged')
  if (data.preferences !== undefined && !Object.values(data.preferences ?? { bad }).every(isText)) bad('the settings are damaged')
  all('people', (p) => isText(p.name) && p.name && Number.isSafeInteger(p.openingMinor) && (p.dueDay === '' || isDay(p.dueDay)))
  all('goals', (g) => isText(g.name) && g.name && isPositive(g.targetMinor) && (g.deadline === '' || isDay(g.deadline)))
  all('goalEntries', (e) => goalIds.has(e.goalId) && isDay(e.day) && Number.isSafeInteger(e.amountMinor))
  all('categories', (c) => isText(c.name) && c.name && isMoneyIn(c.type))
  all('budgets', (b) => (b.categoryId === null || isText(b.categoryId)) && isText(b.categoryName) && /^\d{4}(-\d{2})?$/.test(b.month) && isPositive(b.amountMinor))
  all('recurring', (r) =>
    isPositive(r.amountMinor) && accountIds.has(r.accountId) &&
    (r.type === 'transfer'
      ? accountIds.has(r.toAccountId) && r.toAccountId !== r.accountId
      : isMoneyIn(r.type) && isText(r.categoryId) && isText(r.categoryName)) &&
    LOCAL_FREQUENCIES.includes(r.frequency) && isOptional(r.interval, isPositive) && isDay(r.startDay) && (r.endDay === '' || isDay(r.endDay)) && Number.isSafeInteger(r.added) && r.added >= 0)
  all('transactions', (t) => {
    if (!isDay(t.day) || !accountIds.has(t.accountId)) return false
    if (t.type === 'transfer') return isPositive(t.amountMinor) && accountIds.has(t.toAccountId) && t.toAccountId !== t.accountId &&
      (currencies.get(t.accountId) === currencies.get(t.toAccountId) || isPositive(t.toAmountMinor))
    if (t.type === 'loan') return Number.isSafeInteger(t.amountMinor) && personIds.has(t.personId)
    if (t.type === 'adjustment') return Number.isSafeInteger(t.amountMinor)
    if (currencies.get(t.accountId) && !(isPositive(t.accountMinor) && isRate(t.rate))) return false
    return isMoneyIn(t.type) && isPositive(t.amountMinor) && isText(t.categoryId) && isText(t.categoryName)
  })
}

async function makeKey(password, salt, iterations) {
  const material = await crypto.subtle.importKey('raw', encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

const checksum = async (value) => toBase64(await crypto.subtle.digest('SHA-256', encode(value)))

// Lets the app make encrypted backups later without storing the password. The key can't be
// read out of the browser.
export async function makeBackupKey(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return { key: await makeKey(password, salt, ITERATIONS), salt, iterations: ITERATIONS }
}

// Changes whenever a record does
export const fingerprint = async () => checksum(JSON.stringify(await readAll()))

// secret: a password, or what makeBackupKey returned. Without one the file isn't encrypted.
export async function createBackup(secret = '') {
  const data = JSON.stringify({ ...(await readAll()), receipts: await readReceipts(), preferences: readPreferences() })
  const file = { app: APP, version: VERSION, createdAt: new Date().toISOString() }
  if (!secret) return JSON.stringify({ ...file, checksum: await checksum(data), data })
  const { key, salt, iterations } = typeof secret === 'string' ? await makeBackupKey(secret) : secret
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encode(data))
  return JSON.stringify({ ...file, iterations, salt: toBase64(salt), iv: toBase64(iv), encrypted: toBase64(encrypted) })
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
  if (file?.app !== APP || !Number.isInteger(file.version) || file.version < 1) throw new Error('This is not a backup from this app.')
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
  const data = UPGRADES.slice(file.version - 1).reduce((older, upgrade) => upgrade(older), JSON.parse(json))
  check(data)
  return { data, createdAt: file.createdAt }
}

// Turns what the server returns for an online account into on-device records
export function fromOnlineAccount({ categories, transactions, budgets, recurring, month }) {
  const account = { id: newId(), name: 'Main account', type: 'bank', openingMinor: 0, closed: false }
  const common = (item) => ({
    id: item.id,
    type: item.type,
    amountMinor: toMinor(item.amount, DEFAULT_CURRENCY),
    accountId: account.id,
    categoryId: item.categoryId,
    categoryName: item.categoryName,
    note: item.note || '',
    paymentMethod: item.paymentMethod || '',
  })
  return {
    goals: [],
    goalEntries: [],
    people: [],
    profiles: [],
    places: [],
    invoices: [],
    accounts: [account],
    categories: categories.map(({ id, name, type }) => ({ id, name, type })),
    transactions: transactions.map((t) => ({
      ...common(t),
      day: String(t.date).slice(0, 10),
      merchant: '',
      ...(t.recurring && { recurringKey: `online:${t.id}` }),
    })),
    budgets: budgets.map((b) => ({
      id: `${b.categoryId ?? 'overall'}:${month}`, month, categoryId: b.categoryId, categoryName: b.categoryName, amountMinor: toMinor(b.amount, DEFAULT_CURRENCY),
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
