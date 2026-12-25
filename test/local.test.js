import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { localApi as api, setUp } from '../src/local/api.js'
import { check, createBackup, fromOnlineAccount, openBackup, readAll, replaceAll } from '../src/local/backup.js'
import { newId, STORES, transactAll } from '../src/local/db.js'
import { sumAmounts, toMinor } from '../src/utils/money.js'

const today = new Date().toISOString().slice(0, 10)
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10)
let food, salary, cash

const add = (data) => api.transactions.create({ type: 'expense', amount: 100, categoryId: food.id, date: today, ...data })
const balances = async () => Object.fromEntries((await api.accounts.list()).map((a) => [a.name, a.balance]))
const addBank = async () => {
  await api.accounts.save(null, { name: 'Bank', type: 'bank', openingBalance: '1000.50' })
  return (await api.accounts.list()).find((a) => a.name === 'Bank')
}

beforeEach(async () => {
  await transactAll(STORES, 'readwrite', (db) => Promise.all(STORES.map((s) => db.clear(s))))
  await setUp()
  const categories = await api.categories.list()
  food = categories.find((c) => c.name === 'Food & Dining')
  salary = categories.find((c) => c.name === 'Salary')
  cash = (await api.accounts.list())[0]
})

test('money is exact', () => {
  assert.equal(toMinor('1.005'), 101)
  assert.equal(toMinor(0.29), 29)
  for (const bad of ['', null, undefined, 'abc', Infinity, 1e20, true]) assert.equal(toMinor(bad), null, String(bad))
  assert.equal(sumAmounts([0.1, 0.2]), 0.3)
})

test('ids are unique and sort by time', () => {
  const ids = Array.from({ length: 5000 }, newId)
  assert.deepEqual([...ids].sort(), ids)
  assert.equal(new Set(ids).size, 5000)
  assert.match(ids[0], /^[0-9a-f]{24}$/)
})

test('setting up twice adds nothing', async () => {
  await setUp()
  assert.equal((await api.accounts.list()).length, 1)
  assert.equal((await api.seed.run()).added, 0)
})

test('income and expenses change the balance of their account', async () => {
  const bank = await addBank()
  await add({ amount: 0.1 })
  await add({ amount: 0.2 })
  await add({ type: 'income', amount: 500, categoryId: salary.id, accountId: bank.id })
  assert.deepEqual(await balances(), { Cash: -0.3, Bank: 1500.5 })
  const [t] = (await api.transactions.list()).filter((t) => t.type === 'income')
  assert.equal(t.accountName, 'Bank')
  await api.transactions.update(t.id, { ...t, amount: 200, accountId: cash.id })
  assert.deepEqual(await balances(), { Cash: 199.7, Bank: 1000.5 })
  await api.transactions.delete(t.id)
  assert.deepEqual(await balances(), { Cash: -0.3, Bank: 1000.5 })
})

test('transfers move money without counting as income or spending', async () => {
  const bank = await addBank()
  await api.accounts.transfer({ fromId: bank.id, toId: cash.id, amount: '400.25', date: today })
  assert.deepEqual(await balances(), { Cash: 400.25, Bank: 600.25 })
  assert.equal((await api.transactions.list()).length, 0)
  const [entry] = await api.accounts.activity(bank.id)
  assert.equal(entry.amount, -400.25)
  assert.equal(entry.title, 'Bank to Cash')
  for (const wrong of [{ toId: bank.id }, { amount: 0 }, { toId: 'x' }, { date: '2026-02-31' }, { toId: '' }]) {
    await assert.rejects(api.accounts.transfer({ fromId: bank.id, toId: cash.id, amount: 1, date: today, ...wrong }))
  }
  assert.deepEqual(await balances(), { Cash: 400.25, Bank: 600.25 })
})

test('adjusting sets the actual balance and keeps a record', async () => {
  await add({ amount: 100 })
  await api.accounts.adjust(cash.id, { balance: '-20.5', date: today })
  assert.equal((await balances()).Cash, -20.5)
  assert.equal((await api.accounts.activity(cash.id)).length, 2)
})

test('closed accounts keep their history but take nothing new', async () => {
  await assert.rejects(api.accounts.setClosed(cash.id, true), /at least one/)
  await add({ note: 'old' })
  const bank = await addBank()
  await api.accounts.setClosed(cash.id, true)
  await assert.rejects(add({ accountId: cash.id }), /closed/)
  await add({ note: 'new' })
  const list = await api.transactions.list()
  assert.equal(list.find((t) => t.note === 'new').accountId, bank.id)
  const old = list.find((t) => t.note === 'old')
  await api.transactions.update(old.id, { ...old, amount: 5 })
})

test('wrong input is refused', async () => {
  for (const wrong of [{ amount: -1 }, { amount: 'x' }, { date: '' }, { categoryId: salary.id }, { categoryId: '' }, { type: 'transfer' }]) {
    await assert.rejects(add(wrong), JSON.stringify(wrong))
  }
  await assert.rejects(api.categories.create('food & dining', 'expense'), /already/)
  await assert.rejects(api.accounts.save(null, { name: 'CASH', type: 'bank' }), /already/)
  assert.equal((await api.transactions.list()).length, 0)
})

test('renaming a category updates everything, deleting it keeps transactions', async () => {
  await add()
  await api.budgets.create({ categoryId: food.id, amount: 500, year: 2026, month: 1 })
  await api.categories.update(food.id, 'Eating')
  assert.equal((await api.transactions.list())[0].categoryName, 'Eating')
  assert.equal((await api.budgets.list(2026, 1))[0].categoryName, 'Eating')
  await api.categories.delete(food.id)
  assert.equal((await api.transactions.list())[0].categoryName, 'Eating')
  assert.equal((await api.budgets.list(2026, 1)).length, 0)
})

test('budgets carry over, and count spending', async () => {
  await api.budgets.create({ categoryId: null, amount: 1000, year: 2026, month: 1 })
  await api.budgets.create({ categoryId: null, amount: 2000, year: 2026, month: 3 })
  await add({ amount: 900, date: '2026-02-28' })
  await add({ amount: 50, date: '2026-03-01' })
  const amount = async (month, year = 2026) => (await api.budgets.list(year, month))[0]?.amount
  assert.deepEqual([await amount(12, 2025), await amount(2), await amount(4)], [undefined, 1000, 2000])
  assert.equal((await api.budgets.list(2026, 2))[0].spent, 900)
  assert.equal((await api.budgets.alerts(2026, 2))[0].type, 'warning')
  await api.budgets.delete((await api.budgets.list(2026, 4))[0].id)
  assert.equal(await amount(2), undefined)
})

test('recurring payments are added once, even when run at the same time', async () => {
  await api.recurring.create({ type: 'expense', amount: 10, categoryId: food.id, frequency: 'weekly', startDay: daysAgo(14) })
  const runs = await Promise.all([api.recurring.run(today), api.recurring.run(today), api.recurring.run(today)])
  assert.deepEqual(runs.map((r) => r.created).sort(), [0, 0, 3])
  const list = await api.transactions.list()
  assert.deepEqual(list.map((t) => t.date), [today, daysAgo(7), daysAgo(14)])
  assert.ok(list.every((t) => t.recurring))
  await api.transactions.delete(list[0].id)
  assert.equal((await api.recurring.run(today)).created, 0)
})

test('backups restore everything, with or without a password', async () => {
  const bank = await addBank()
  await add({ note: 'दूध' })
  await api.accounts.transfer({ fromId: bank.id, toId: cash.id, amount: 5, date: today })
  const before = await readAll()
  const plain = await createBackup()
  const secret = await createBackup('long password')
  assert.ok(!secret.includes('Bank') && !secret.includes(food.id))
  await add({ note: 'later' })
  for (const [file, password] of [[plain], [secret, 'long password']]) {
    await replaceAll((await openBackup(file, password)).data)
    assert.deepEqual(await readAll(), before)
  }
  assert.deepEqual(await openBackup(secret), { locked: true })
  await assert.rejects(openBackup(secret, 'wrong'), /Wrong password/)
})

test('damaged or foreign backups change nothing', async () => {
  await add()
  const before = await readAll()
  const file = await createBackup()
  await assert.rejects(openBackup(file.replace('Cash', 'Cosh')), /damaged/)
  await assert.rejects(openBackup(file.slice(0, -20)), /damaged/)
  await assert.rejects(openBackup('{"a":1}'), /not a backup/)
  await assert.rejects(openBackup(file.replace(/"version":\d+/, '"version":99')), /newer version/)
  const broken = (change) => {
    const data = structuredClone(before)
    change(data)
    return data
  }
  for (const change of [
    (d) => (d.transactions[0].amountMinor = 1.5),
    (d) => (d.transactions[0].accountId = 'gone'),
    (d) => d.categories.push(d.categories[0]),
    (d) => (d.accounts = []),
    (d) => delete d.budgets,
  ]) assert.throws(() => check(broken(change)), /can't be used/)
  assert.deepEqual(await readAll(), before)
})

test('a failure part way through a restore keeps the old data', async () => {
  await add()
  const before = await readAll()
  const data = structuredClone(before)
  // Two payments with the same key pass the checks but are refused by the database
  data.transactions = ['a', 'b'].map((id) => ({ ...before.transactions[0], id, recurringKey: 'same' }))
  await assert.rejects(async () => replaceAll(data))
  assert.deepEqual(await readAll(), before)
})

test('copies an online account', async () => {
  const item = { type: 'expense', amount: 19.99, categoryId: 'c1', categoryName: 'Food', note: '', paymentMethod: 'UPI' }
  const data = fromOnlineAccount({
    month: '2026-03',
    categories: [{ id: 'c1', name: 'Food', type: 'expense' }],
    transactions: [{ ...item, id: 't1', date: '2026-03-05T00:00:00.000Z', recurring: true }, { ...item, id: 't2', date: '2026-03-06T00:00:00.000Z' }],
    budgets: [{ id: 'b', categoryId: null, categoryName: 'Total spending', amount: 100 }],
    recurring: [
      { ...item, id: 'r1', frequency: 'monthly', startDay: '2026-01-31', endDay: '', nextDay: '2026-03-31' },
      { ...item, id: 'r2', frequency: 'weekly', startDay: '2026-01-01', endDay: '2026-01-10', nextDay: null },
    ],
  })
  await replaceAll(data)
  assert.equal((await balances())['Main account'], -39.98)
  const list = await api.recurring.list()
  assert.deepEqual(list.map((r) => [r.id, r.nextDay]), [['r1', '2026-03-31'], ['r2', null]])
  assert.equal((await api.budgets.list(2026, 3))[0].spent, 39.98)
})
