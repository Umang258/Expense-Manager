import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { localApi as api, setUp } from '../src/local/api.js'
import { createBackup, openBackup, readAll, replaceAll } from '../src/local/backup.js'
import { setProfile } from '../src/local/db.js'
import { findHeader, guessDateFormat, guessMapping, markDuplicates, parseAmount, parseCsv, parseDate, readRows } from '../src/utils/csv.js'
import { getMainCurrency } from '../src/utils/currencies.js'
import { formatCurrency } from '../src/utils/helpers.js'
import { invoiceStatus, invoiceTotals, nextInvoiceNumber } from '../src/utils/invoices.js'
import { fromMinor, toMinor } from '../src/utils/money.js'
import { getPeriod, getTrend, groupTotals, inPeriod } from '../src/utils/reports.js'
import { filterTransactions } from '../src/utils/transactions.js'

before(setUp)
const account = async (name) => (await api.accounts.list()).find((a) => a.name === name)
const category = async (type) => (await api.categories.list(type))[0].id

test('currencies have the right decimals', () => {
  assert.equal(toMinor('1.234', 'KWD'), 1234)
  assert.equal(toMinor('500', 'JPY'), 500)
  assert.equal(fromMinor(1050, 'USD'), 10.5)
  assert.equal(formatCurrency(1246.4), '₹1,246.40')
  assert.equal(formatCurrency(100000), '₹1,00,000')
  assert.equal(formatCurrency(1.5, 'USD'), '$1.50')
  assert.equal(formatCurrency(100000, 'JPY'), '¥100,000')
})

test('accounts in another currency keep both amounts', async () => {
  await assert.rejects(api.accounts.save(null, { name: 'Wise', type: 'bank', currency: 'USD' }), /exchange rate/)
  await api.accounts.save(null, { name: 'Wise', type: 'bank', currency: 'USD', rate: 80, openingBalance: 100 })
  let wise = await account('Wise')
  assert.deepEqual([wise.balance, wise.mainBalance, wise.currency], [100, 8000, 'USD'])

  await api.transactions.create({ type: 'expense', amount: 10.5, rate: 85, accountId: wise.id, categoryId: await category('expense'), date: '2026-01-10' })
  let [t] = await api.transactions.list()
  assert.deepEqual([t.amount, t.accountAmount, t.rate, t.currency], [892.5, 10.5, 85, 'USD'])
  assert.equal((await account('Wise')).balance, 89.5)

  // A new saved rate changes today's value, but not past entries
  await api.profiles.setRate('USD', 90)
  await api.transactions.update(t.id, { ...t, amount: 20 })
  ;[t] = await api.transactions.list()
  assert.deepEqual([t.amount, t.rate], [1700, 85])
  assert.equal((await account('Wise')).mainBalance, 7200)

  const cash = await account('Cash')
  await assert.rejects(api.accounts.transfer({ fromId: wise.id, toId: cash.id, amount: 30, date: '2026-01-11' }), /Amount/)
  await api.accounts.transfer({ fromId: wise.id, toId: cash.id, amount: 30, received: 2600, date: '2026-01-11' })
  assert.deepEqual([(await account('Wise')).balance, (await account('Cash')).balance], [50, 2600])
  await api.accounts.adjust(wise.id, { balance: 49.99, date: '2026-01-12' })
  assert.equal((await account('Wise')).balance, 49.99)
  await assert.rejects(api.recurring.create({ type: 'expense', frequency: 'monthly', amount: 5, accountId: wise.id, categoryId: await category('expense'), startDay: new Date().toISOString().slice(0, 10) }), /in INR/)

  const s = await api.accounts.statement(wise.id, '2026-01-11', '2026-01-31')
  assert.deepEqual([s.opening, s.closing, s.rows.map((r) => r.balance)], [80, 49.99, [50, 49.99]])
  await assert.rejects(api.accounts.setClosed(cash.id, true), /at least one open account in INR/)

  // Removing the account's entries by switching back to rupees drops the other amounts
  await api.transactions.update(t.id, { ...t, amount: 5, accountId: cash.id })
  ;[t] = await api.transactions.list()
  assert.deepEqual([t.amount, t.currency], [5, undefined])
})

test('a profile can have its own currency until it has amounts', async () => {
  await assert.rejects(api.profiles.setCurrency('KWD'), /before you add/)
  const id = await api.profiles.save(null, { name: 'Kuwait' })
  setProfile(id)
  await setUp()
  await api.profiles.setCurrency('KWD')
  await api.transactions.create({ type: 'income', amount: 1.234, categoryId: await category('income'), date: '2026-01-10' })
  assert.equal((await account('Cash')).balance, 1.234)
  await api.profiles.save(id, { name: 'Kuwait City' })
  setProfile()
  await setUp()
  assert.equal(getMainCurrency(), 'INR')
  setProfile(id)
  await setUp()
  assert.equal(getMainCurrency(), 'KWD', 'renaming keeps it')
  setProfile()
  await setUp()
})

test('invoice totals', () => {
  const totals = invoiceTotals({ discountPercent: 10, lines: [{ quantity: 3, price: 33.33, taxPercent: 18 }, { quantity: 1.5, price: 100, taxPercent: 5 }, { quantity: 1, price: 10 }] })
  assert.deepEqual([totals.subtotal, totals.discount, totals.taxes, totals.total], [259.99, 26, [{ percent: 5, amount: 6.75 }, { percent: 18, amount: 16.2 }], 256.94])
  assert.equal(nextInvoiceNumber([{ number: 'A-009' }, { number: 'A-002' }]), 'A-010')
  assert.equal(nextInvoiceNumber([]), 'INV-001')
  assert.equal(invoiceStatus({ dueDay: '2026-01-01', paidDay: '' }, '2026-01-02'), 'overdue')
})

test('paying an invoice adds the income once', async () => {
  const draft = { number: 'INV-001', customer: 'Asha', issueDay: '2026-02-01', dueDay: '', lines: [{ description: 'Design', quantity: 2, price: 500, taxPercent: 18 }] }
  await assert.rejects(api.invoices.save(null, { ...draft, lines: [] }), /at least one/)
  await api.invoices.save(null, draft)
  await assert.rejects(api.invoices.save(null, { ...draft, number: 'inv-001' }), /already exists/)
  const cash = await account('Cash')
  const get = async () => (await api.invoices.list())[0]
  const pay = async () => api.invoices.markPaid((await get()).id, { date: '2026-02-03', accountId: cash.id, categoryId: await category('income') })
  await pay()
  await assert.rejects(pay(), /already paid/)
  await assert.rejects(api.invoices.save((await get()).id, draft), /is paid/)
  assert.equal((await account('Cash')).balance, cash.balance + 1180)
  await api.transactions.delete((await get()).transactionId)
  assert.equal((await get()).paidDay, '', 'deleting the income makes it unpaid')
  await pay()
  await api.invoices.markUnpaid((await get()).id)
  assert.equal((await account('Cash')).balance, cash.balance)
})

test('reads bank files', () => {
  const rows = parseCsv('\uFEFFAccount,123\r\n\r\nTxn Date,Narration,Withdrawal Amt.,Deposit Amt.,Balance\r\n"03/04/26","UPI, ""tea""",1,"1,250.50"\n')
  assert.equal(findHeader(rows), 1)
  assert.deepEqual(rows[2].slice(0, 2), ['03/04/26', 'UPI, "tea"'])
  assert.deepEqual(guessMapping(rows[1]), { date: 0, note: 1, debit: 2, credit: 3 })
  assert.deepEqual(['1,234.50', '1.234,50', '(500)', '₹ 1,00,000', '20.00 Dr', '-5', '12,5', 'abc', ''].map(parseAmount), [1234.5, 1234.5, -500, 100000, -20, -5, 12.5, null, null])
  assert.deepEqual([parseDate('31/12/2026', 'dmy'), parseDate('12-31-26', 'mdy'), parseDate('2026-12-31 10:00', 'ymd'), parseDate('5 Dec 2026', 'dmy'), parseDate('31/02/2026', 'dmy')], ['2026-12-31', '2026-12-31', '2026-12-31', '2026-12-05', null])
  assert.equal(guessDateFormat(['03/04/2026', '12/25/2026']), 'mdy')
  assert.equal(guessDateFormat(['03/04/2026']), 'dmy')
})

test('imports rows, finds duplicates and saves all or nothing', async () => {
  const cash = await account('Cash')
  const rows = parseCsv('Date,Amount,Category,Note\n01/03/2026,-50,Tea,a\n01/03/2026,-50,Tea,b\n02/03/2026,900,,c\nbad,5,,d')
  const read = (list) => readRows(list.slice(1), guessMapping(list[0]), { dateFormat: 'dmy', positive: 'income' })
  const parsed = read(rows)
  assert.deepEqual(parsed.map((r) => [r.type, r.amount, r.error]), [['expense', 50, ''], ['expense', 50, ''], ['income', 900, ''], ['income', 5, 'Date not recognised']])
  const options = { accountId: cash.id, createCategories: true, fallback: { income: await category('income'), expense: await category('expense') } }
  const before = (await api.transactions.list()).length
  await assert.rejects(api.transactions.importMany([parsed[0], { ...parsed[2], date: 'x' }], options), /date/)
  assert.equal((await api.transactions.list()).length, before)
  await api.transactions.importMany([parsed[0], parsed[2]], options)
  const list = await api.transactions.list()
  assert.equal(list.length, before + 2)
  assert.ok(list.some((t) => t.categoryName === 'Tea'))
  assert.deepEqual(markDuplicates(parsed, list, cash.id).map((r) => r.duplicate), [true, false, true, false])
})

test('backups keep currencies and invoices', async () => {
  const all = await readAll()
  await replaceAll((await openBackup(await createBackup(), '')).data)
  assert.deepEqual(await readAll(), JSON.parse(JSON.stringify(all)))
  const broken = structuredClone(all)
  delete broken.transactions.find((t) => t.toAmountMinor).toAmountMinor
  await assert.rejects(replaceAll(broken), /damaged/)
})

test('reports for any period', () => {
  const list = [
    { date: '2025-12-31', type: 'expense', amount: 1, categoryName: 'A', accountName: 'X' },
    { date: '2026-01-01', type: 'income', amount: 100, categoryName: 'B', accountName: 'X' },
    { date: '2026-03-05', type: 'expense', amount: 30.1, categoryName: 'A', accountName: 'Y' },
    { date: '2026-03-06', type: 'expense', amount: 0.2, categoryName: 'A', accountName: '' },
  ]
  const year = getPeriod('year', new Date(2026, 5, 1), {}, list)
  assert.equal(inPeriod(list, year).length, 3)
  const trend = getTrend(list, year)
  assert.equal(trend.length, 12)
  assert.deepEqual(trend[2], { name: 'Mar 26', income: 0, expense: 30.3, saved: 69.7 })
  assert.equal(getTrend(list, { from: '2026-03-01', to: '2026-03-31' }).length, 31)
  assert.equal(getPeriod('all', new Date(), {}, list).from, '2025-12-31')
  assert.deepEqual(groupTotals(list, 'accountName', 'None'), { Y: 30.1, X: 1, None: 0.2 })
  assert.equal(filterTransactions(list, { min: '1', max: '50' }).length, 2)
})
