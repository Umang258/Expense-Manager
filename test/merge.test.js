import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { localApi as api, setUp } from '../src/local/api.js'
import { createBackup, makeBackupKey, mergeAll, openBackup, readAll, replaceAll } from '../src/local/backup.js'
import { eraseEverything, readDevice, setProfile, writeDevice } from '../src/local/db.js'
import { mergeRecords } from '../src/local/merge.js'
import { canAdd } from '../src/utils/plan.js'
import { isBackupDue } from '../src/utils/preferences.js'
import { buildReminders, getStreak } from '../src/utils/reminders.js'

const today = new Date().toISOString().slice(0, 10)
const open = async (file) => (await openBackup(file)).data
const spend = async (name, amount, extra = {}) => {
  const category = (await api.categories.list('expense')).find((c) => c.name === name)
  await api.transactions.create({ type: 'expense', amount, categoryId: category.id, date: today, note: name, ...extra })
}
const cash = async () => (await api.accounts.list()).find((a) => a.name === 'Cash')

before(setUp)

test('merging adds what is missing, once', async () => {
  await spend('Grocery', 10, { receiptId: await api.receipts.add(new Blob(['photo'], { type: 'image/webp' })) })
  await api.budgets.create({ categoryId: (await api.categories.list('expense'))[0].id, amount: 100, year: 2026, month: 1 })
  await api.recurring.create({ type: 'expense', frequency: 'daily', amount: 1, categoryId: (await api.categories.list('expense'))[0].id, startDay: today })
  await api.recurring.run(today)
  await api.people.save(null, { name: 'Asha', openingBalance: 50 })
  const old = await open(await createBackup())

  // Merging a backup of the same device changes nothing
  const same = await readAll()
  assert.equal(await mergeAll(old), 0)
  assert.deepEqual(await readAll(), same)

  // A deleted entry comes back, and newer changes are kept
  const [first] = (await api.transactions.list()).filter((t) => t.note === 'Grocery')
  await api.transactions.delete(first.id)
  await spend('Rent', 500)
  assert.equal(await mergeAll(old), 1)
  assert.equal((await cash()).balance, -511)
  assert.equal(await (await api.receipts.get(first.receiptId)).text(), 'photo')

  // A phone that was set up separately: same names, other ids
  await eraseEverything()
  await setUp()
  await spend('Grocery', 7)
  await api.budgets.create({ categoryId: (await api.categories.list('expense')).find((c) => c.name === 'Grocery').id, amount: 5, year: 2026, month: 1 })
  assert.equal(await mergeAll(old), 2)
  assert.equal((await api.accounts.list()).length, 1)
  assert.equal((await cash()).balance, -18)
  const names = (await api.categories.list('expense')).map((c) => c.name)
  assert.equal(new Set(names).size, names.length, 'no category twice')
  const ids = new Set((await api.categories.list()).map((c) => c.id))
  assert.ok((await readAll()).transactions.every((t) => ids.has(t.categoryId)))
  assert.deepEqual(await api.recurring.run(today), { created: 0 }, 'payments are not added again')
  assert.equal(await mergeAll(old), 0, 'a second time adds nothing')
})

test('merging keeps both sides when they differ', async () => {
  const mine = await readAll()
  const theirs = structuredClone(mine)
  const account = { id: 'x', name: 'Bank', type: 'bank', openingMinor: 100, closed: false }
  const { data } = mergeRecords({ ...mine, accounts: [...mine.accounts, account] }, { ...theirs, accounts: [...theirs.accounts, { ...account, id: 'y', openingMinor: 200 }] })
  assert.deepEqual(data.accounts.slice(-2).map((a) => [a.name, a.openingMinor]), [['Bank', 100], ['Bank (2)', 200]])
  theirs.profiles = [{ id: 'main', name: 'Personal', kind: 'personal', currency: 'USD' }]
  assert.throws(() => mergeRecords(mine, theirs), /main currency/)

  // An invoice paid differently on each side has one payment only
  const invoice = { id: 'i', number: 'A-1', customer: 'C', issueDay: today, dueDay: '', paidDay: '', transactionId: null, lines: [] }
  const paid = { id: 'pay', type: 'income', day: today, amountMinor: 1, accountId: mine.accounts[0].id, categoryId: 'c', categoryName: 'C' }
  const result = mergeRecords({ ...mine, invoices: [invoice] }, { ...mine, transactions: [paid], invoices: [{ ...invoice, paidDay: today, transactionId: 'pay' }] })
  assert.equal(result.added, 0)
})

test('merging brings back other profiles', async () => {
  const id = await api.profiles.save(null, { name: 'Shop' })
  setProfile(id)
  await setUp()
  await spend('Rent', 9)
  setProfile()
  const file = await open(await createBackup())
  await api.profiles.delete(id)
  assert.equal(await mergeAll(file), 1)
  setProfile(id)
  assert.equal((await cash()).balance, -9)
  setProfile()
})

test('backups can use a saved key instead of the password', async () => {
  await writeDevice({ id: 'drive', ...(await makeBackupKey('secret words')) })
  const file = await createBackup(await readDevice('drive'))
  assert.doesNotMatch(file, /Grocery/)
  await assert.rejects(openBackup(file, 'wrong'), /Wrong password/)
  await replaceAll((await openBackup(file, 'secret words')).data)
  await assert.rejects(crypto.subtle.exportKey('raw', (await readDevice('drive')).key), 'the key stays in the browser')
  await eraseEverything()
  assert.equal(await readDevice('drive'), undefined)
})

test('reminders', () => {
  const now = new Date(2026, 5, 3, 12) // a Wednesday
  const t = (date, amount, type = 'expense') => ({ date, amount, type, categoryName: 'Food' })
  const transactions = [t('2026-05-20', 100), t('2026-05-27', 50), t('2026-05-31', 25), t('2026-06-01', 5), t('2026-06-02', 5), t('2026-04-10', 350), t('2026-05-01', 1000, 'income')]
  assert.deepEqual(getStreak(transactions, '2026-06-03'), { count: 3, hasToday: false })
  const data = {
    transactions, now, backup: { schedule: 'weekly', last: '2026-05-27' },
    recurring: [{ id: 'r', type: 'expense', note: 'Rent', nextDay: '2026-06-05', amount: 900 }, { id: 's', type: 'expense', note: 'Later', nextDay: '2026-07-01', amount: 1 }],
    goals: [{ id: 'g', name: 'Goa', percent: 60 }],
    invoices: [{ id: 'i', number: 'A-1', customer: 'Asha', dueDay: '2026-06-01', paidDay: '' }],
  }
  const items = buildReminders(data)
  assert.deepEqual(items.map((i) => i.id), ['bill:r:2026-06-05', 'invoice:i:2026-06-01', 'goal:g:50', 'backup:2026-06-03', 'streak:2026-06-03', 'weekly:2026-23', 'monthly:2026-05'])
  assert.equal(items.find((i) => i.type === 'weekly').text, 'Last week: ₹75 spent, 25% less than before')
  assert.equal(items.find((i) => i.type === 'monthly').text, 'May: ₹175 spent, 50% less than before, ₹825 saved')
  assert.ok(items.every((i) => !/Rent|Goa|Asha|₹/.test(i.plain)), 'notifications can leave out details')
  assert.ok(buildReminders({ ...data, off: ['goal'] }).every((i) => i.type !== 'goal'))
})

test('backup schedule and plans', () => {
  assert.equal(isBackupDue('weekly', '2026-06-01', '2026-06-07'), false)
  assert.equal(isBackupDue('weekly', '2026-06-01', '2026-06-08'), true)
  assert.equal(isBackupDue('never', null, '2026-06-08'), false)
  assert.equal(canAdd('invoices'), true)
  assert.equal(canAdd('invoices', ['invoices'], false), false)
  assert.equal(canAdd('invoices', ['invoices'], true), true)
})
