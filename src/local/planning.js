import { formatCurrency } from '../utils/helpers.js'
import { fromMinor, toMinor } from '../utils/money.js'
import { newId, transact } from './db.js'
import { fail, find, newestFirst, pickMainAccount, readAmount, readDay, text } from './shared.js'

const sum = (list) => list.reduce((total, item) => total + item.amountMinor, 0)
const byCreation = (a, b) => (a.id < b.id ? -1 : 1)

// Money set aside for a goal is a plan. It stays in the accounts it is in.
export const goals = {
  list: () =>
    transact(['goals', 'goalEntries'], 'readonly', async (db) => {
      const entries = await db.getAll('goalEntries')
      return (await db.getAll('goals')).sort(byCreation).map((g) => {
        const savedMinor = sum(entries.filter((e) => e.goalId === g.id))
        return {
          id: g.id, name: g.name, deadline: g.deadline, target: fromMinor(g.targetMinor), saved: fromMinor(savedMinor),
          left: fromMinor(Math.max(0, g.targetMinor - savedMinor)), percent: Math.min(100, Math.floor((savedMinor / g.targetMinor) * 100)),
        }
      })
    }),

  save: (id, data) =>
    transact(['goals'], 'readwrite', async (db) => {
      const current = id ? await find(db, 'goals', id, 'Goal') : { id: newId() }
      await db.put('goals', {
        ...current,
        name: text(data.name) || fail('Name is required'),
        targetMinor: readAmount(data.target),
        deadline: data.deadline ? readDay(data.deadline) : '',
      })
    }),

  delete: (id) =>
    transact(['goals', 'goalEntries'], 'readwrite', async (db) => {
      for (const e of await db.getAll('goalEntries')) if (e.goalId === id) await db.remove('goalEntries', e.id)
      await db.remove('goals', id)
    }),

  entries: (id) =>
    transact(['goalEntries'], 'readonly', async (db) =>
      (await db.getAll('goalEntries')).filter((e) => e.goalId === id).sort(newestFirst).map((e) => ({ id: e.id, date: e.day, amount: fromMinor(e.amountMinor) }))
    ),

  addEntry: (goalId, { withdraw, amount, date }) =>
    transact(['goals', 'goalEntries'], 'readwrite', async (db) => {
      await find(db, 'goals', goalId, 'Goal')
      const minor = readAmount(amount)
      const saved = sum((await db.getAll('goalEntries')).filter((e) => e.goalId === goalId))
      if (withdraw && minor > saved) fail(`You can take out at most ${formatCurrency(fromMinor(saved))}`)
      await db.put('goalEntries', { id: newId(), goalId, day: readDay(date), amountMinor: withdraw ? -minor : minor })
    }),

  deleteEntry: (id) =>
    transact(['goalEntries'], 'readwrite', async (db) => {
      const entry = await find(db, 'goalEntries', id, 'Entry')
      const others = (await db.getAll('goalEntries')).filter((e) => e.goalId === entry.goalId && e.id !== id)
      if (sum(others) < 0) fail('Delete the withdrawals first, because they used this money')
      await db.remove('goalEntries', id)
    }),
}

// Lending changes an account but isn't income or spending, so each payment is a
// transaction of its own type. amountMinor is the change to the account.
export const people = {
  list: () =>
    transact(['people', 'transactions'], 'readonly', async (db) => {
      const loans = (await db.getAll('transactions')).filter((t) => t.type === 'loan')
      return (await db.getAll('people')).sort(byCreation).map((p) => ({
        id: p.id,
        name: p.name,
        dueDay: p.dueDay,
        // Above zero: they owe you. Below zero: you owe them.
        balance: fromMinor(p.openingMinor - sum(loans.filter((t) => t.personId === p.id))),
      }))
    }),

  save: (id, data) =>
    transact(['people'], 'readwrite', async (db) => {
      const name = text(data.name) || fail('Name is required')
      if ((await db.getAll('people')).some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase())) fail(`${name} is already in your list`)
      const current = id
        ? await find(db, 'people', id, 'Person')
        : { id: newId(), openingMinor: toMinor(data.openingBalance || 0) ?? fail('The amount is not valid') }
      await db.put('people', { ...current, name, dueDay: data.dueDay ? readDay(data.dueDay) : '' })
    }),

  delete: (id) =>
    transact(['people', 'transactions'], 'readwrite', async (db) => {
      // Their payments explain account balances, so they can't disappear with the person
      if ((await db.getAll('transactions')).some((t) => t.personId === id)) fail('Delete the payments in their ledger first')
      await db.remove('people', id)
    }),

  entries: (id) =>
    transact(['transactions', 'accounts'], 'readonly', async (db) => {
      const names = new Map((await db.getAll('accounts')).map((a) => [a.id, a.name]))
      return (await db.getAll('transactions'))
        .filter((t) => t.personId === id)
        .sort(newestFirst)
        .map((t) => ({ id: t.id, date: t.day, note: t.note, accountName: names.get(t.accountId), amount: fromMinor(t.amountMinor) }))
    }),

  // gave: money you handed over, whether lending or paying back
  addEntry: (personId, { gave, amount, date, accountId, note }) =>
    transact(['people', 'transactions', 'accounts'], 'readwrite', async (db) => {
      await find(db, 'people', personId, 'Person')
      const minor = readAmount(amount)
      const account = await pickMainAccount(db, accountId)
      await db.put('transactions', {
        id: newId(), type: 'loan', personId, accountId: account.id, amountMinor: gave ? -minor : minor, day: readDay(date), note: text(note),
      })
    }),
}
