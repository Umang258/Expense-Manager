import { FREQUENCIES, isDay, nextDay } from '../../server/utils/recurrence.js'
import { DEFAULT_CATEGORIES } from '../../server/utils/defaultCategories.js'
import { fromMinor, toMinor } from '../utils/money.js'
import { newId, transact } from './db.js'

// Does the same job as the server, with the same methods and results, but keeps
// everything on this device. Amounts are stored in whole paise (amountMinor).

export const ACCOUNT_TYPES = ['cash', 'bank', 'card', 'savings', 'investment', 'wallet']
const OVERALL_NAME = 'Total spending'

const text = (v) => (typeof v === 'string' ? v.trim() : '')
const byName = (a, b) => a.name.localeCompare(b.name)
const fail = (message) => {
  throw new Error(message)
}

function readAmount(value) {
  const minor = toMinor(value)
  return minor > 0 ? minor : fail('Amount must be positive')
}

function readDay(value) {
  const day = String(value ?? '').slice(0, 10)
  return isDay(day) ? day : fail('A valid date is required')
}

const find = async (db, store, id, what) => (id && (await db.get(store, id))) || fail(`${what} not found`)

// How much a transaction changes the balance of an account
export function effect(t, accountId) {
  if (t.type === 'transfer') return (t.toAccountId === accountId ? t.amountMinor : 0) - (t.accountId === accountId ? t.amountMinor : 0)
  if (t.accountId !== accountId) return 0
  return t.type === 'expense' ? -t.amountMinor : t.amountMinor // adjustments can be negative
}

const balanceOf = (account, transactions) => transactions.reduce((sum, t) => sum + effect(t, account.id), account.openingMinor)

const openAccounts = (accounts) => accounts.filter((a) => !a.closed).sort((a, b) => (a.id < b.id ? -1 : 1))

// Uses the chosen account, or the oldest open one
async function pickAccount(db, id, currentId) {
  if (!id) return openAccounts(await db.getAll('accounts'))[0] ?? fail('Add an account first')
  const account = await find(db, 'accounts', id, 'Account')
  return account.closed && id !== currentId ? fail(`${account.name} is closed`) : account
}

// A category that has since been deleted can stay on a record that already uses it
async function pickCategory(db, id, type, current) {
  const category = id && (await db.get('categories', id))
  if (category?.type === type) return { categoryId: category.id, categoryName: category.name }
  if (current && current.categoryId === id) return { categoryId: id, categoryName: current.categoryName }
  return fail('Category is required')
}

const transactionJson = (t, accounts) => ({
  id: t.id,
  type: t.type,
  amount: fromMinor(t.amountMinor),
  accountId: t.accountId,
  accountName: accounts.get(t.accountId)?.name ?? '',
  categoryId: t.categoryId,
  categoryName: t.categoryName,
  note: t.note,
  merchant: t.merchant,
  paymentMethod: t.paymentMethod,
  date: t.day,
  recurring: Boolean(t.recurringKey),
})

const recurringJson = ({ amountMinor, added, ...r }) => ({ ...r, amount: fromMinor(amountMinor), nextDay: nextDay({ ...r, added }) })

const newestFirst = (a, b) => b.day.localeCompare(a.day) || (a.id < b.id ? 1 : -1)

const accounts = {
  list: () =>
    transact(['accounts', 'transactions'], 'readonly', async (db) => {
      const transactions = await db.getAll('transactions')
      const list = (await db.getAll('accounts')).sort((a, b) => (a.id < b.id ? -1 : 1))
      return list.map((a) => ({ id: a.id, name: a.name, type: a.type, closed: a.closed, balance: fromMinor(balanceOf(a, transactions)) }))
    }),

  save: (id, data) =>
    transact(['accounts'], 'readwrite', async (db) => {
      const name = text(data.name) || fail('Name is required')
      if (!ACCOUNT_TYPES.includes(data.type)) fail('Account type is required')
      const taken = (await db.getAll('accounts')).some((a) => a.id !== id && a.name.toLowerCase() === name.toLowerCase())
      if (taken) fail(`You already have an account called "${name}"`)
      if (id) {
        await db.put('accounts', { ...(await find(db, 'accounts', id, 'Account')), name, type: data.type })
      } else {
        const openingMinor = toMinor(data.openingBalance || 0) ?? fail('The opening balance is not a valid amount')
        await db.put('accounts', { id: newId(), name, type: data.type, openingMinor, closed: false })
      }
    }),

  setClosed: (id, closed) =>
    transact(['accounts'], 'readwrite', async (db) => {
      const account = await find(db, 'accounts', id, 'Account')
      if (closed && openAccounts(await db.getAll('accounts')).every((a) => a.id === id)) fail('You need at least one open account')
      await db.put('accounts', { ...account, closed })
    }),

  // Everything that changed one account, newest first
  activity: (id) =>
    transact(['transactions', 'accounts'], 'readonly', async (db) => {
      const names = new Map((await db.getAll('accounts')).map((a) => [a.id, a.name]))
      const list = (await db.getAll('transactions')).filter((t) => t.accountId === id || t.toAccountId === id)
      return list.sort(newestFirst).map((t) => ({
        id: t.id,
        type: t.type,
        date: t.day,
        note: t.note,
        title:
          t.type === 'transfer'
            ? `${names.get(t.accountId)} to ${names.get(t.toAccountId)}`
            : t.type === 'adjustment' ? 'Balance adjustment' : t.categoryName,
        amount: fromMinor(effect(t, id)),
      }))
    }),

  // One record covers both accounts, so money can't leave one without reaching the other
  transfer: ({ fromId, toId, amount, date, note }) =>
    transact(['transactions', 'accounts'], 'readwrite', async (db) => {
      if (!fromId || !toId) fail('Choose both accounts')
      if (fromId === toId) fail('Choose two different accounts')
      const [from, to] = [await pickAccount(db, fromId), await pickAccount(db, toId)]
      await db.put('transactions', {
        id: newId(), type: 'transfer', accountId: from.id, toAccountId: to.id,
        amountMinor: readAmount(amount), day: readDay(date), note: text(note),
      })
    }),

  // Records the difference, so the history still explains the balance
  adjust: (id, { balance, date }) =>
    transact(['transactions', 'accounts'], 'readwrite', async (db) => {
      const account = await find(db, 'accounts', id, 'Account')
      const target = toMinor(balance) ?? fail('Enter the actual balance')
      const amountMinor = target - balanceOf(account, await db.getAll('transactions'))
      if (amountMinor === 0) return
      await db.put('transactions', { id: newId(), type: 'adjustment', accountId: id, amountMinor, day: readDay(date), note: '' })
    }),
}

const categories = {
  list: (type) =>
    transact(['categories'], 'readonly', async (db) =>
      (await db.getAll('categories')).filter((c) => !type || c.type === type).sort(byName)
    ),

  create: (name, type) => saveCategory(null, name, type),
  update: (id, name) => saveCategory(id, name),

  // Transactions are kept, and still show the category name they were saved with
  delete: (id) =>
    transact(['categories', 'budgets'], 'readwrite', async (db) => {
      await find(db, 'categories', id, 'Category')
      for (const b of await db.getAll('budgets')) if (b.categoryId === id) await db.remove('budgets', b.id)
      await db.remove('categories', id)
    }),
}

function saveCategory(id, value, newType) {
  return transact(['categories', 'budgets', 'recurring', 'transactions'], 'readwrite', async (db) => {
    const name = text(value) || fail('Name is required')
    const category = id ? await find(db, 'categories', id, 'Category') : { id: newId(), type: newType }
    const taken = (await db.getAll('categories')).some(
      (c) => c.id !== category.id && c.type === category.type && c.name.toLowerCase() === name.toLowerCase()
    )
    if (taken) fail(`You already have a category called "${name}"`)
    await db.put('categories', { ...category, name })
    if (!id) return
    // These keep their own copy of the name
    for (const store of ['budgets', 'recurring', 'transactions']) {
      for (const item of await db.getAll(store)) {
        if (item.categoryId === id) await db.put(store, { ...item, categoryName: name })
      }
    }
  })
}

const seedCategories = async (db) => {
  const key = (c) => `${c.type}:${c.name.toLowerCase()}`
  const existing = new Set((await db.getAll('categories')).map(key))
  const missing = DEFAULT_CATEGORIES.filter((c) => !existing.has(key(c)))
  for (const c of missing) await db.put('categories', { id: newId(), ...c })
  return { added: missing.length }
}

const TRANSACTION_STORES = ['transactions', 'accounts', 'categories']

async function readTransaction(db, data, type, current) {
  const category = await pickCategory(db, data.categoryId, type, current)
  const account = await pickAccount(db, data.accountId || current?.accountId, current?.accountId)
  return {
    amountMinor: readAmount(data.amount),
    day: readDay(data.date),
    accountId: account.id,
    ...category,
    note: text(data.note),
    merchant: text(data.merchant),
    paymentMethod: text(data.paymentMethod),
  }
}

const transactions = {
  // Transfers and adjustments aren't income or spending, so they are only shown on the account
  list: () =>
    transact(['transactions', 'accounts'], 'readonly', async (db) => {
      const byId = new Map((await db.getAll('accounts')).map((a) => [a.id, a]))
      const list = (await db.getAll('transactions')).filter((t) => t.type === 'income' || t.type === 'expense')
      return list.sort(newestFirst).map((t) => transactionJson(t, byId))
    }),

  create: (data) =>
    transact(TRANSACTION_STORES, 'readwrite', async (db) => {
      if (!['income', 'expense'].includes(data.type)) fail('Type is required')
      await db.put('transactions', { id: newId(), type: data.type, ...(await readTransaction(db, data, data.type)) })
    }),

  update: (id, data) =>
    transact(TRANSACTION_STORES, 'readwrite', async (db) => {
      const current = await find(db, 'transactions', id, 'Transaction')
      if (!['income', 'expense'].includes(current.type)) fail('This cannot be edited')
      await db.put('transactions', { ...current, ...(await readTransaction(db, data, current.type, current)) })
    }),

  delete: (id) =>
    transact(['transactions'], 'readwrite', async (db) => {
      await find(db, 'transactions', id, 'Transaction')
      await db.remove('transactions', id)
    }),
}

const RECURRING_STORES = ['recurring', 'accounts', 'categories']

async function readRecurring(db, data, type, startDay, current) {
  const endDay = data.endDay ? readDay(data.endDay) : ''
  if (endDay && endDay < startDay) fail('The last date must be after the first date')
  return {
    amountMinor: readAmount(data.amount),
    accountId: (await pickAccount(db, data.accountId || current?.accountId, current?.accountId)).id,
    ...(await pickCategory(db, data.categoryId, type, current)),
    note: text(data.note),
    paymentMethod: text(data.paymentMethod),
    endDay,
  }
}

const recurring = {
  list: () =>
    transact(['recurring'], 'readonly', async (db) => {
      const key = (r) => r.nextDay ?? '9999' // finished ones last
      return (await db.getAll('recurring')).map(recurringJson).sort((a, b) => key(a).localeCompare(key(b)))
    }),

  create: (data) =>
    transact(RECURRING_STORES, 'readwrite', async (db) => {
      const { type, frequency } = data
      if (!['income', 'expense'].includes(type) || !FREQUENCIES.includes(frequency)) fail('Type and frequency are required')
      const startDay = readDay(data.startDay)
      if (startDay < new Date(Date.now() - 366 * 86400000).toISOString().slice(0, 10)) fail('The first date can be at most a year ago')
      await db.put('recurring', { id: newId(), type, frequency, startDay, added: 0, ...(await readRecurring(db, data, type, startDay)) })
    }),

  update: (id, data) =>
    transact(RECURRING_STORES, 'readwrite', async (db) => {
      const current = await find(db, 'recurring', id, 'Recurring payment')
      await db.put('recurring', { ...current, ...(await readRecurring(db, data, current.type, current.startDay, current)) })
    }),

  delete: (id) => transact(['recurring'], 'readwrite', (db) => db.remove('recurring', id)),

  // Adds every payment due up to today. The payments and the count of how many were
  // added are saved together, so running it again never adds one twice.
  run: (today) =>
    transact(['recurring', 'transactions'], 'readwrite', async (db) => {
      readDay(today)
      let created = 0
      for (const r of await db.getAll('recurring')) {
        let { added } = r
        for (let day = nextDay(r); day && day <= today; day = nextDay({ ...r, added })) {
          await db.put('transactions', {
            id: newId(), type: r.type, amountMinor: r.amountMinor, day, accountId: r.accountId,
            categoryId: r.categoryId, categoryName: r.categoryName, note: r.note, merchant: '',
            paymentMethod: r.paymentMethod, recurringKey: `${r.id}:${added}`,
          })
          added++
          created++
        }
        if (added !== r.added) await db.put('recurring', { ...r, added })
      }
      return { created }
    }),
}

const monthKey = (year, month) => `${year}-${String(month).padStart(2, '0')}`

// A budget applies from the month it was set until a later one replaces it
const budgetsFor = (year, month) =>
  transact(['budgets', 'transactions'], 'readonly', async (db) => {
    const current = new Map()
    const key = monthKey(year, month)
    for (const b of (await db.getAll('budgets')).filter((b) => b.month <= key).sort((a, b) => a.month.localeCompare(b.month))) {
      current.set(b.categoryId, b)
    }
    const expenses = (await db.getAll('transactions')).filter((t) => t.type === 'expense' && t.day.startsWith(key))
    return [...current.values()]
      .map((b) => {
        const spentMinor = expenses.reduce((sum, t) => sum + (b.categoryId === null || b.categoryId === t.categoryId ? t.amountMinor : 0), 0)
        return { ...b, spentMinor, percentUsed: (spentMinor / b.amountMinor) * 100 }
      })
      .sort((a, b) => Boolean(a.categoryId) - Boolean(b.categoryId) || a.categoryName.localeCompare(b.categoryName))
  })

const budgets = {
  list: async (year, month) =>
    (await budgetsFor(year, month)).map((b) => ({
      id: b.id,
      categoryId: b.categoryId,
      categoryName: b.categoryName,
      amount: fromMinor(b.amountMinor),
      spent: fromMinor(b.spentMinor),
      remaining: fromMinor(Math.max(0, b.amountMinor - b.spentMinor)),
      percentUsed: Math.min(100, b.percentUsed),
    })),

  alerts: async (year, month) =>
    (await budgetsFor(year, month))
      .filter((b) => b.percentUsed >= 80)
      .map((b) => ({ type: b.percentUsed >= 100 ? 'exceeded' : 'warning', categoryName: b.categoryName, budget: fromMinor(b.amountMinor), spent: fromMinor(b.spentMinor), percentUsed: b.percentUsed })),

  create: ({ categoryId, amount, year, month }) =>
    transact(['budgets', 'categories'], 'readwrite', async (db) => {
      const category = categoryId === null ? { categoryId, categoryName: OVERALL_NAME } : await pickCategory(db, categoryId, 'expense')
      const key = monthKey(year, month)
      await db.put('budgets', { id: `${categoryId ?? 'overall'}:${key}`, month: key, amountMinor: readAmount(amount), ...category })
    }),

  // Earlier amounts go too, because they would otherwise apply again
  delete: (id) =>
    transact(['budgets'], 'readwrite', async (db) => {
      const budget = await find(db, 'budgets', id, 'Budget')
      for (const b of await db.getAll('budgets')) if (b.categoryId === budget.categoryId) await db.remove('budgets', b.id)
    }),
}

// Prepares the database the first time. Does nothing if there is already an account.
export const setUp = () =>
  transact(['accounts', 'categories'], 'readwrite', async (db) => {
    if ((await db.getAll('accounts')).length > 0) return
    await db.put('accounts', { id: newId(), name: 'Cash', type: 'cash', openingMinor: 0, closed: false })
    await seedCategories(db)
  })

export const localApi = {
  accounts,
  categories,
  transactions,
  recurring,
  budgets,
  seed: { run: () => transact(['categories'], 'readwrite', seedCategories) },
}
