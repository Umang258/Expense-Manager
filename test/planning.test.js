import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { cardStatus } from '../src/local/creditCard.js'
import { budgetLevel, getForecast } from '../src/utils/budgets.js'
import { describeSchedule, upcomingDays } from '../src/utils/recurring.js'

const today = new Date().toISOString().slice(0, 10)
const shift = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)
const oldAccount = { id: 'a1', name: 'Cash', type: 'cash', openingMinor: 100000, closed: false }
const oldRecurring = { id: 'r1', type: 'expense', amountMinor: 500, accountId: 'a1', categoryId: 'c1', categoryName: 'Food', note: 'old', paymentMethod: '', frequency: 'weekly', startDay: shift(3), endDay: '', added: 0 }
let api, backup

// Makes a database as version 1 of the app left it, before the current code opens it
before(async () => {
  await new Promise((resolve, reject) => {
    const request = indexedDB.open('expense-manager-local', 1)
    request.onupgradeneeded = () => {
      for (const s of ['accounts', 'categories', 'recurring', 'budgets']) request.result.createObjectStore(s, { keyPath: 'id' })
      request.result.createObjectStore('transactions', { keyPath: 'id' }).createIndex('recurringKey', 'recurringKey', { unique: true })
      request.transaction.objectStore('accounts').put(oldAccount)
      request.transaction.objectStore('categories').put({ id: 'c1', name: 'Food', type: 'expense' })
      request.transaction.objectStore('recurring').put(oldRecurring)
    }
    request.onsuccess = () => resolve(request.result.close())
    request.onerror = () => reject(request.error)
  })
  api = (await import('../src/local/api.js')).localApi
  backup = await import('../src/local/backup.js')
})

const cash = async () => (await api.accounts.list()).find((a) => a.id === 'a1').balance
const byNote = async (note) => (await api.recurring.list()).find((r) => r.note === note)

test('records from version 1 survive the upgrade', async () => {
  assert.equal(await cash(), 1000)
  const r = await byNote('old')
  assert.deepEqual([r.interval, r.paused, r.nextDay], [1, false, shift(3)])
  assert.deepEqual(await api.goals.list(), [])
})

test('a version 1 backup can still be restored', async () => {
  const data = JSON.stringify({ accounts: [oldAccount], categories: [], recurring: [oldRecurring], budgets: [], transactions: [] })
  const hash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data))).toString('base64')
  const opened = await backup.openBackup(JSON.stringify({ app: 'expense-manager', version: 1, createdAt: '', checksum: hash, data }))
  assert.deepEqual(opened.data.people, [])
})

test('goals: deposits, withdrawals and limits', async () => {
  await api.goals.save(null, { name: 'Trip', target: 300, deadline: '2027-01-31' })
  const goal = async () => (await api.goals.list())[0]
  const { id } = await goal()
  await api.goals.addEntry(id, { amount: 100.1, date: today })
  await api.goals.addEntry(id, { amount: 50, date: today, withdraw: true })
  await assert.rejects(api.goals.addEntry(id, { amount: 50.11, date: today, withdraw: true }), /at most/)
  assert.deepEqual([(await goal()).saved, (await goal()).left, (await goal()).percent], [50.1, 249.9, 16])
  assert.equal(await cash(), 1000, 'goals do not move money')
  const deposit = (await api.goals.entries(id)).find((e) => e.amount > 0)
  await assert.rejects(api.goals.deleteEntry(deposit.id), /withdrawals first/)
  await api.goals.addEntry(id, { amount: 400, date: today })
  assert.equal((await goal()).percent, 100)
})

test('lending changes the account and the ledger, not income or spending', async () => {
  await api.people.save(null, { name: 'Asha', dueDay: shift(2), openingBalance: '100' })
  const asha = async () => (await api.people.list())[0]
  const { id } = await asha()
  await api.people.addEntry(id, { gave: true, amount: 300, date: today })
  assert.deepEqual([await cash(), (await asha()).balance], [700, 400])
  await api.people.addEntry(id, { gave: false, amount: 450, date: today, note: 'UPI' })
  assert.deepEqual([await cash(), (await asha()).balance], [1150, -50])
  assert.equal((await api.transactions.list()).length, 0)
  assert.equal((await api.accounts.activity('a1'))[0].title, 'Received from Asha')
  await assert.rejects(api.people.delete(id), /ledger first/)
  await assert.rejects(api.people.save(null, { name: 'asha' }), /already/)
  for (const e of await api.people.entries(id)) await api.transactions.delete(e.id)
  await api.people.delete(id)
  assert.equal(await cash(), 1000)
})

test('recurring: daily, intervals, skip, pause and transfers', async () => {
  const base = { type: 'expense', amount: 1, categoryId: 'c1' }
  const count = async (note) => (await api.transactions.list()).filter((t) => t.note === note).length
  await api.recurring.create({ ...base, note: 'daily', frequency: 'daily', startDay: shift(-2) })
  await api.recurring.create({ ...base, note: 'third', frequency: 'daily', interval: 3, startDay: shift(-6) })
  await api.recurring.run(today)
  assert.deepEqual([await count('daily'), await count('third')], [3, 3])
  assert.equal((await byNote('third')).nextDay, shift(3))

  await api.recurring.skip((await byNote('third')).id)
  assert.equal((await byNote('third')).nextDay, shift(6))

  const { id } = await byNote('daily')
  await api.recurring.setPaused(id, true, today)
  assert.equal((await byNote('daily')).nextDay, null)
  await api.recurring.run(shift(5))
  assert.equal(await count('daily'), 3)
  await api.recurring.setPaused(id, false, shift(5))
  assert.equal((await byNote('daily')).nextDay, shift(5), 'nothing is added for the pause')

  await api.accounts.save(null, { name: 'Savings', type: 'savings' })
  const savings = (await api.accounts.list()).find((a) => a.name === 'Savings')
  await assert.rejects(api.recurring.create({ type: 'transfer', amount: 5, frequency: 'monthly', startDay: today, accountId: 'a1', toAccountId: 'a1' }))
  await api.recurring.create({ type: 'transfer', amount: 5, frequency: 'monthly', startDay: today, accountId: 'a1', toAccountId: savings.id, note: 'save' })
  await api.recurring.run(today)
  assert.equal((await api.accounts.list()).find((a) => a.name === 'Savings').balance, 5)
  assert.equal(await count('save'), 0)
  await assert.rejects(api.accounts.setClosed(savings.id, true), /recurring payment uses/)
  await assert.rejects(api.recurring.create({ ...base, frequency: 'daily', interval: 0, startDay: today }))
})

test('yearly and monthly budgets are separate', async () => {
  await api.budgets.create({ categoryId: null, amount: 5000, year: 2025, month: 6, period: 'year' })
  await api.budgets.create({ categoryId: null, amount: 100, year: 2025, month: 6 })
  await api.transactions.create({ type: 'expense', amount: 80, categoryId: 'c1', date: '2025-06-10' })
  await api.transactions.create({ type: 'expense', amount: 4000, categoryId: 'c1', date: '2025-02-10' })
  const list = await api.budgets.list(2025, 6)
  assert.deepEqual(list.map((b) => [b.period, b.spent]), [['month', 80], ['year', 4080]])
  assert.equal((await api.budgets.alerts(2025, 6)).length, 2)
  assert.deepEqual((await api.budgets.list(2025, 5)).map((b) => b.period), ['year'], 'a yearly budget covers the whole year')
  await api.budgets.delete(list[1].id)
  assert.deepEqual((await api.budgets.list(2025, 6)).map((b) => b.period), ['month'])
})

test('everything survives a backup', async () => {
  await api.people.save(null, { name: 'Ravi' })
  await api.people.addEntry((await api.people.list())[0].id, { gave: true, amount: 1, date: today })
  const all = await backup.readAll()
  assert.ok(all.goalEntries.length && all.people.length)
  const { data } = await backup.openBackup(await backup.createBackup())
  await backup.replaceAll(data)
  assert.deepEqual(await backup.readAll(), all)
  const broken = structuredClone(all)
  broken.people = []
  assert.throws(() => backup.check(broken), /can't be used/)
})

test('credit card cycle', () => {
  const card = { openingMinor: 0, limitMinor: 100000, statementDay: 20, dueDay: 5 }
  const spent = [{ day: '2026-03-10', minor: -30000 }, { day: '2026-03-25', minor: -10000 }]
  const status = cardStatus(card, spent, '2026-03-28')
  assert.deepEqual(status, {
    outstandingMinor: 40000, availableMinor: 60000, statementDate: '2026-03-20', nextStatementDate: '2026-04-20', dueDate: '2026-04-05', amountDueMinor: 30000,
  })
  assert.equal(cardStatus(card, [...spent, { day: '2026-03-27', minor: 30000 }], '2026-03-28').amountDueMinor, 0)
  assert.equal(cardStatus(card, spent, '2026-04-10').dueDate, '2026-04-05', 'stays overdue until the next statement')
  const end = cardStatus({ ...card, statementDay: 31, dueDay: 15 }, [], '2026-03-05')
  assert.deepEqual([end.statementDate, end.dueDate, end.nextStatementDate], ['2026-02-28', '2026-03-15', '2026-03-31'])
  assert.deepEqual(cardStatus({ openingMinor: 5000 }, [], '2026-03-05'), { outstandingMinor: 0, availableMinor: null })
})

test('budget levels and forecast', () => {
  assert.deepEqual([10, 50, 75, 90, 100].map((p) => budgetLevel(p).label), ['', 'Half used', 'Getting close', 'Almost used up', 'Limit reached'])
  const now = new Date(2026, 5, 10, 9) // day 10 of 30
  const t = (day, amount, extra) => ({ type: 'expense', categoryId: 'c1', date: day, amount, ...extra })
  const rent = { type: 'expense', categoryId: 'c2', amount: 5000, frequency: 'monthly', startDay: '2026-01-20', nextDay: '2026-06-20' }
  const transactions = [t('2026-06-02', 1000), t('2026-06-01', 700, { recurring: true }), t('2026-05-30', 999)]
  const forecast = (budget, date = now) => getForecast({ budget, transactions, recurring: [rent], now: date })
  assert.equal(forecast({ categoryId: null }), 3000 + 700 + 5000)
  assert.equal(forecast({ categoryId: 'c1' }), 3700)
  assert.equal(forecast({ categoryId: null }, new Date(2026, 5, 4)), null)
})

test('schedules', () => {
  assert.equal(describeSchedule({ frequency: 'weekly', interval: 2 }), 'every 2 weeks')
  assert.equal(describeSchedule({ frequency: 'monthly' }), 'every month')
  const r = { frequency: 'monthly', interval: 1, startDay: '2026-01-31', nextDay: '2026-02-28', endDay: '2026-04-01' }
  assert.deepEqual(upcomingDays(r, '2026-01-01', '2026-12-31'), ['2026-02-28', '2026-03-31'])
})
