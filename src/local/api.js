import { format } from 'date-fns'
import { FREQUENCIES, nextDay } from '../../server/utils/recurrence.js'
import { DEFAULT_CATEGORIES } from '../../server/utils/defaultCategories.js'
import { getMainCurrency, setMainCurrency } from '../utils/currencies.js'
import { fromMinor, toMinor } from '../utils/money.js'
import { cardStatus } from './creditCard.js'
import { getProfile, MAIN_PROFILE, newId, removeReceipts, transact } from './db.js'
import { invoices } from './invoices.js'
import { goals, people } from './planning.js'
import { places, profiles, receipts } from './extras.js'
import { fail, find, newestFirst, openAccounts, pickAccount, pickCategory, pickMainAccount, readAmount, readCurrency, readDay, readMoney, readRate, text } from './shared.js'

// Does the same job as the server, with the same methods and results, but keeps
// everything on this device. Amounts are stored in whole paise (amountMinor).

export const ACCOUNT_TYPES = ['cash', 'bank', 'card', 'savings', 'investment', 'wallet']
export const LOCAL_FREQUENCIES = ['daily', ...FREQUENCIES]
const MAX_INTERVAL = 365
const OVERALL_NAME = 'Total spending'

const byName = (a, b) => a.name.localeCompare(b.name)

// How much a transaction changes the balance of an account, in the account's currency.
// Transfers and adjustments have their amount in that currency already.
export function effect(t, accountId) {
  if (t.type === 'transfer') return (t.toAccountId === accountId ? (t.toAmountMinor ?? t.amountMinor) : 0) - (t.accountId === accountId ? t.amountMinor : 0)
  if (t.accountId !== accountId) return 0
  const minor = t.accountMinor ?? t.amountMinor
  return t.type === 'expense' ? -minor : minor // adjustments and loans can be negative
}

const balanceOf = (account, transactions) => transactions.reduce((sum, t) => sum + effect(t, account.id), account.openingMinor)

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
  location: t.location ?? '',
  receiptId: t.receiptId ?? null,
  paymentMethod: t.paymentMethod,
  date: t.day,
  recurring: Boolean(t.recurringKey),
  // Only for accounts in another currency
  ...(t.accountMinor && { currency: accounts.get(t.accountId).currency, accountAmount: fromMinor(t.accountMinor, accounts.get(t.accountId).currency), rate: t.rate }),
})

const recurringJson = ({ amountMinor, added, ...r }) => ({
  ...r,
  categoryName: r.type === 'transfer' ? 'Transfer' : r.categoryName,
  interval: r.interval ?? 1,
  paused: Boolean(r.paused),
  amount: fromMinor(amountMinor),
  nextDay: r.paused ? null : nextDay({ ...r, added }),
})

// Credit cards can have a limit and the days of the month for the statement and payment
function readCard(data, currency) {
  if (data.type !== 'card') return {}
  const readDayOfMonth = (value) => {
    if (!value) return null
    const day = Number(value)
    return Number.isInteger(day) && day >= 1 && day <= 31 ? day : fail('Days must be between 1 and 31')
  }
  const statementDay = readDayOfMonth(data.statementDay)
  const dueDay = readDayOfMonth(data.dueDay)
  if (Boolean(statementDay) !== Boolean(dueDay)) fail('Enter both the statement day and the payment day, or neither')
  return { limitMinor: data.limit ? readAmount(data.limit, currency) : null, statementDay, dueDay }
}

function cardJson(account, transactions, today) {
  if (account.type !== 'card') return null
  const changes = transactions.map((t) => ({ day: t.day, minor: effect(t, account.id) })).filter((c) => c.minor !== 0)
  const { outstandingMinor, availableMinor, amountDueMinor, ...dates } = cardStatus(account, changes, today)
  return {
    limit: account.limitMinor ? fromMinor(account.limitMinor, account.currency) : null,
    statementDay: account.statementDay ?? null,
    dueDay: account.dueDay ?? null,
    outstanding: fromMinor(outstandingMinor, account.currency),
    available: availableMinor === null ? null : fromMinor(availableMinor, account.currency),
    amountDue: amountDueMinor === undefined ? null : fromMinor(amountDueMinor, account.currency),
    ...dates,
  }
}

// Everything that changed one account, oldest first
const history = (id) =>
  transact(['transactions', 'accounts', 'people'], 'readonly', async (db) => {
    const account = await find(db, 'accounts', id, 'Account')
    const persons = new Map((await db.getAll('people')).map((p) => [p.id, p.name]))
    const names = new Map((await db.getAll('accounts')).map((a) => [a.id, a.name]))
    const list = (await db.getAll('transactions')).filter((t) => t.accountId === id || t.toAccountId === id)
    const items = list.sort(newestFirst).reverse().map((t) => ({
      id: t.id,
      type: t.type,
      date: t.day,
      note: t.note,
      title: {
        transfer: () => `${names.get(t.accountId)} to ${names.get(t.toAccountId)}`,
        adjustment: () => 'Balance adjustment',
        loan: () => `${t.amountMinor < 0 ? 'Paid to' : 'Received from'} ${persons.get(t.personId)}`,
      }[t.type]?.() ?? t.categoryName,
      amount: fromMinor(effect(t, id), account.currency),
    }))
    return { account, items }
  })

const accounts = {
  list: (today = format(new Date(), 'yyyy-MM-dd')) =>
    transact(['accounts', 'transactions', 'profiles'], 'readonly', async (db) => {
      const transactions = await db.getAll('transactions')
      const { rates = {} } = await db.profile()
      const list = (await db.getAll('accounts')).sort((a, b) => (a.id < b.id ? -1 : 1))
      return list.map((a) => {
        const balance = fromMinor(balanceOf(a, transactions), a.currency)
        return {
          id: a.id, name: a.name, type: a.type, closed: a.closed, balance, card: cardJson(a, transactions, today),
          currency: a.currency ?? getMainCurrency(),
          foreign: Boolean(a.currency),
          rate: a.currency ? rates[a.currency] : 1,
          // In the main currency, at the saved rate
          mainBalance: a.currency ? fromMinor(toMinor(balance * rates[a.currency])) : balance,
        }
      })
    }),

  save: (id, data) =>
    transact(['accounts', 'profiles'], 'readwrite', async (db) => {
      const name = text(data.name) || fail('Name is required')
      if (!ACCOUNT_TYPES.includes(data.type)) fail('Account type is required')
      const taken = (await db.getAll('accounts')).some((a) => a.id !== id && a.name.toLowerCase() === name.toLowerCase())
      if (taken) fail(`You already have an account called "${name}"`)
      if (id) {
        const account = await find(db, 'accounts', id, 'Account')
        await db.put('accounts', { ...account, name, type: data.type, ...readCard(data, account.currency) })
      } else {
        // Accounts in the main currency don't store it. The currency can't change later.
        const currency = data.currency && data.currency !== getMainCurrency() ? readCurrency(data.currency) : undefined
        if (currency) {
          const profile = await db.profile()
          await db.saveProfile({ ...profile, rates: { ...profile.rates, [currency]: readRate(data.rate || profile.rates?.[currency]) } })
        }
        const openingMinor = toMinor(data.openingBalance || 0, currency) ?? fail('The opening balance is not a valid amount')
        await db.put('accounts', { id: newId(), name, type: data.type, openingMinor, closed: false, ...(currency && { currency }), ...readCard(data, currency) })
      }
    }),

  setClosed: (id, closed) =>
    transact(['accounts', 'recurring'], 'readwrite', async (db) => {
      const account = await find(db, 'accounts', id, 'Account')
      if (closed) {
        const user = (await db.getAll('recurring')).find((r) => (r.accountId === id || r.toAccountId === id) && nextDay(r))
        if (user) fail(`A recurring payment uses this account (${user.note || user.categoryName || 'Transfer'}). Change or stop it first.`)
      }
      if (closed && openAccounts(await db.getAll('accounts')).every((a) => a.id === id || a.currency)) fail(`You need at least one open account in ${getMainCurrency()}`)
      await db.put('accounts', { ...account, closed })
    }),

  // Everything that changed one account, newest first
  activity: (id) => history(id).then(({ items }) => items.reverse()),

  // One account between two days, oldest first, with the balance after each entry
  statement: async (id, from, to) => {
    if (readDay(from) > readDay(to)) fail('The From date is after the To date')
    const { account, items } = await history(id)
    const { currency } = account
    let minor = account.openingMinor
    const add = (list) => list.map((i) => ({ ...i, balance: fromMinor((minor += toMinor(i.amount, currency)), currency) }))
    add(items.filter((i) => i.date < from))
    const opening = fromMinor(minor, currency)
    const rows = add(items.filter((i) => i.date >= from && i.date <= to))
    return { opening, rows, closing: fromMinor(minor, currency) }
  },

  // One record covers both accounts, so money can't leave one without reaching the other
  transfer: ({ fromId, toId, amount, received, date, note }) =>
    transact(['transactions', 'accounts'], 'readwrite', async (db) => {
      if (!fromId || !toId) fail('Choose both accounts')
      if (fromId === toId) fail('Choose two different accounts')
      const [from, to] = [await pickAccount(db, fromId), await pickAccount(db, toId)]
      await db.put('transactions', {
        id: newId(), type: 'transfer', accountId: from.id, toAccountId: to.id,
        amountMinor: readAmount(amount, from.currency), day: readDay(date), note: text(note),
        // What arrived, if the accounts have different currencies
        ...(from.currency !== to.currency && { toAmountMinor: readAmount(received, to.currency) }),
      })
    }),

  // Records the difference, so the history still explains the balance
  adjust: (id, { balance, date }) =>
    transact(['transactions', 'accounts'], 'readwrite', async (db) => {
      const account = await find(db, 'accounts', id, 'Account')
      const target = toMinor(balance, account.currency) ?? fail('Enter the actual balance')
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

  // The default category is chosen for you when nothing else fits. There is one for
  // income and one for expenses.
  style: (id, { icon, color, isDefault }) =>
    transact(['categories'], 'readwrite', async (db) => {
      const category = await find(db, 'categories', id, 'Category')
      if (isDefault) {
        for (const c of await db.getAll('categories')) {
          if (c.type === category.type && c.isDefault) await db.put('categories', { ...c, isDefault: false })
        }
      }
      await db.put('categories', { ...category, icon: text(icon).slice(0, 16), color: /^#[0-9a-f]{6}$/i.test(color) ? color : '', isDefault: Boolean(isDefault) })
    }),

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

const TRANSACTION_STORES = ['transactions', 'accounts', 'categories', 'profiles']

async function readTransaction(db, data, type, current) {
  const category = await pickCategory(db, data.categoryId, type, current)
  const account = await pickAccount(db, data.accountId || current?.accountId, current?.accountId)
  // An old rate is kept when an entry is edited, so past reports don't change
  const oldRate = current?.accountId === account.id ? current.rate : undefined
  return {
    // The amount is in the currency of the account
    ...readMoney(account, data.amount, data.rate || oldRate || (await db.profile()).rates?.[account.currency]),
    day: readDay(data.date),
    accountId: account.id,
    ...category,
    note: text(data.note),
    merchant: text(data.merchant),
    location: text(data.location ?? current?.location),
    receiptId: (data.receiptId === undefined ? current?.receiptId : data.receiptId) || null,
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

  update: async (id, data) => {
    const oldReceipt = await transact(TRANSACTION_STORES, 'readwrite', async (db) => {
      const current = await find(db, 'transactions', id, 'Transaction')
      if (!['income', 'expense'].includes(current.type)) fail('This cannot be edited')
      const next = { ...current, ...(await readTransaction(db, data, current.type, current)) }
      await db.put('transactions', next)
      return next.receiptId === current.receiptId ? null : current.receiptId
    })
    if (oldReceipt) await removeReceipts([oldReceipt])
  },

  // Saves all of them or none. Unknown categories are created, or replaced by the
  // fallback for their type.
  importMany: (rows, { accountId, fallback, createCategories }) =>
    transact(TRANSACTION_STORES, 'readwrite', async (db) => {
      const key = (type, name) => `${type}:${name.toLowerCase()}`
      const known = new Map((await db.getAll('categories')).map((c) => [key(c.type, c.name), c.id]))
      for (const row of rows) {
        const name = text(row.categoryName)
        let categoryId = name && known.get(key(row.type, name))
        if (!categoryId && name && createCategories) {
          categoryId = newId()
          await db.put('categories', { id: categoryId, name, type: row.type })
          known.set(key(row.type, name), categoryId)
        }
        await db.put('transactions', { id: newId(), type: row.type, ...(await readTransaction(db, { ...row, accountId, categoryId: categoryId || fallback[row.type] }, row.type)) })
      }
    }),

  removeReceipt: async (id) => {
    const { receiptId } = await transact(['transactions'], 'readwrite', async (db) => {
      const current = await find(db, 'transactions', id, 'Transaction')
      await db.put('transactions', { ...current, receiptId: null })
      return current
    })
    if (receiptId) await removeReceipts([receiptId])
  },

  delete: async (id) => {
    const { receiptId } = await transact(['transactions', 'invoices'], 'readwrite', async (db) => {
      const current = await find(db, 'transactions', id, 'Transaction')
      await db.remove('transactions', id)
      // An invoice isn't paid any more if its payment is deleted
      for (const i of await db.getAll('invoices')) {
        if (i.transactionId === id) await db.put('invoices', { ...i, paidDay: '', transactionId: null })
      }
      return current
    })
    if (receiptId) await removeReceipts([receiptId])
  },
}

const RECURRING_STORES = ['recurring', 'accounts', 'categories']

async function readRecurring(db, data, type, startDay, current) {
  const endDay = data.endDay ? readDay(data.endDay) : ''
  if (endDay && endDay < startDay) fail('The last date must be after the first date')
  const account = await pickMainAccount(db, data.accountId || current?.accountId, current?.accountId)
  const target = {}
  if (type === 'transfer') {
    const toId = data.toAccountId || current?.toAccountId || fail('Choose both accounts')
    if (toId === account.id) fail('Choose two different accounts')
    target.toAccountId = (await pickMainAccount(db, toId, current?.toAccountId)).id
  } else {
    Object.assign(target, await pickCategory(db, data.categoryId, type, current))
  }
  return {
    amountMinor: readAmount(data.amount),
    accountId: account.id,
    ...target,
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
      if (!['income', 'expense', 'transfer'].includes(type) || !LOCAL_FREQUENCIES.includes(frequency)) fail('Type and frequency are required')
      const interval = Number(data.interval ?? 1)
      if (!Number.isInteger(interval) || interval < 1 || interval > MAX_INTERVAL) fail(`Repeat every 1 to ${MAX_INTERVAL}`)
      const startDay = readDay(data.startDay)
      if (startDay < new Date(Date.now() - 366 * 86400000).toISOString().slice(0, 10)) fail('The first date can be at most a year ago')
      await db.put('recurring', { id: newId(), type, frequency, interval, startDay, added: 0, paused: false, ...(await readRecurring(db, data, type, startDay)) })
    }),

  update: (id, data) =>
    transact(RECURRING_STORES, 'readwrite', async (db) => {
      const current = await find(db, 'recurring', id, 'Recurring payment')
      await db.put('recurring', { ...current, ...(await readRecurring(db, data, current.type, current.startDay, current)) })
    }),

  delete: (id) => transact(['recurring'], 'readwrite', (db) => db.remove('recurring', id)),

  // Leaves out the next payment only
  skip: (id) =>
    transact(['recurring'], 'readwrite', async (db) => {
      const current = await find(db, 'recurring', id, 'Recurring payment')
      if (!nextDay(current)) fail('There is no payment left to skip')
      await db.put('recurring', { ...current, added: current.added + 1 })
    }),

  // Payments that fell in the pause are left out, not added later
  setPaused: (id, paused, today) =>
    transact(['recurring'], 'readwrite', async (db) => {
      const current = await find(db, 'recurring', id, 'Recurring payment')
      let { added } = current
      if (!paused && current.paused) {
        for (let day = nextDay(current); day && day < today; day = nextDay({ ...current, added })) added++
      }
      await db.put('recurring', { ...current, added, paused })
    }),

  // Adds every payment due up to today. The payments and the count of how many were
  // added are saved together, so running it again never adds one twice.
  run: (today) =>
    transact(['recurring', 'transactions'], 'readwrite', async (db) => {
      readDay(today)
      let created = 0
      for (const r of await db.getAll('recurring')) {
        if (r.paused) continue
        let { added } = r
        for (let day = nextDay(r); day && day <= today; day = nextDay({ ...r, added })) {
          await db.put('transactions', {
            id: newId(), type: r.type, amountMinor: r.amountMinor, day, accountId: r.accountId,
            ...(r.type === 'transfer'
              ? { toAccountId: r.toAccountId }
              : { categoryId: r.categoryId, categoryName: r.categoryName, merchant: '', paymentMethod: r.paymentMethod }),
            note: r.note, recurringKey: `${r.id}:${added}`,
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

// Yearly budgets have only the year as their month. A budget applies from the month or
// year it was set until a later one replaces it.
const isYearly = (b) => b.month.length === 4

const budgetsFor = (year, month) =>
  transact(['budgets', 'transactions'], 'readonly', async (db) => {
    const current = new Map()
    const key = monthKey(year, month)
    const periodOf = (b) => (isYearly(b) ? key.slice(0, 4) : key)
    const saved = (await db.getAll('budgets')).filter((b) => b.month <= periodOf(b)).sort((a, b) => a.month.localeCompare(b.month))
    for (const b of saved) current.set(`${b.categoryId}:${isYearly(b)}`, b)
    const expenses = (await db.getAll('transactions')).filter((t) => t.type === 'expense')
    return [...current.values()]
      .map((b) => {
        const counts = (t) => t.day.startsWith(periodOf(b)) && (b.categoryId === null || b.categoryId === t.categoryId)
        const spentMinor = expenses.reduce((sum, t) => sum + (counts(t) ? t.amountMinor : 0), 0)
        return { ...b, spentMinor, percentUsed: (spentMinor / b.amountMinor) * 100 }
      })
      .sort((a, b) => isYearly(a) - isYearly(b) || Boolean(a.categoryId) - Boolean(b.categoryId) || a.categoryName.localeCompare(b.categoryName))
  })

const budgets = {
  list: async (year, month) =>
    (await budgetsFor(year, month)).map((b) => ({
      id: b.id,
      period: isYearly(b) ? 'year' : 'month',
      categoryId: b.categoryId,
      categoryName: b.categoryName,
      amount: fromMinor(b.amountMinor),
      spent: fromMinor(b.spentMinor),
      remaining: fromMinor(Math.max(0, b.amountMinor - b.spentMinor)),
      percentUsed: Math.min(100, b.percentUsed),
    })),

  alerts: async (year, month) =>
    (await budgetsFor(year, month))
      .filter((b) => b.percentUsed >= 75)
      .map((b) => ({
        id: b.id,
        type: b.percentUsed >= 100 ? 'exceeded' : 'warning',
        categoryName: isYearly(b) ? `${b.categoryName} (year)` : b.categoryName,
        budget: fromMinor(b.amountMinor),
        spent: fromMinor(b.spentMinor),
        percentUsed: b.percentUsed,
      })),

  create: ({ categoryId, amount, year, month, period }) =>
    transact(['budgets', 'categories'], 'readwrite', async (db) => {
      const category = categoryId === null ? { categoryId, categoryName: OVERALL_NAME } : await pickCategory(db, categoryId, 'expense')
      const key = period === 'year' ? String(year) : monthKey(year, month)
      const suffix = getProfile() === MAIN_PROFILE ? '' : `:${getProfile()}`
      await db.put('budgets', { id: `${categoryId ?? 'overall'}:${key}${suffix}`, month: key, amountMinor: readAmount(amount), ...category })
    }),

  // Earlier amounts go too, because they would otherwise apply again
  delete: (id) =>
    transact(['budgets'], 'readwrite', async (db) => {
      const budget = await find(db, 'budgets', id, 'Budget')
      for (const b of await db.getAll('budgets')) {
        if (b.categoryId === budget.categoryId && isYearly(b) === isYearly(budget)) await db.remove('budgets', b.id)
      }
    }),
}

// Prepares the open profile the first time, and starts using its currency
export async function setUp() {
  const { currency } = await transact(['accounts', 'categories', 'profiles'], 'readwrite', async (db) => {
    if ((await db.getAll('accounts')).length === 0) {
      await db.put('accounts', { id: newId(), name: 'Cash', type: 'cash', openingMinor: 0, closed: false })
      await seedCategories(db)
    }
    return db.profile()
  })
  setMainCurrency(currency)
}

export const localApi = {
  accounts,
  categories,
  transactions,
  recurring,
  budgets,
  goals,
  invoices,
  people,
  places,
  profiles,
  receipts,
  seed: { run: () => transact(['categories'], 'readwrite', seedCategories) },
}
