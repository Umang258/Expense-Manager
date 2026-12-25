import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { localApi as api, setUp } from '../src/local/api.js'
import { createBackup, openBackup, readAll, replaceAll } from '../src/local/backup.js'
import { getProfile, putReceipt, receiptIds, setProfile } from '../src/local/db.js'
import { parseReceipt } from '../src/utils/receiptText.js'

const today = new Date().toISOString().slice(0, 10)
const photo = (text) => new Blob([text], { type: 'image/webp' })
const add = async (data) => {
  const [category] = await api.categories.list('expense')
  await api.transactions.create({ type: 'expense', amount: 10, categoryId: category.id, date: today, ...data })
}
const latest = async () => (await api.transactions.list())[0]

before(setUp)

test('receipt photos follow their transaction', async () => {
  await add({ receiptId: await api.receipts.add(photo('one')) })
  let t = await latest()
  assert.equal(await (await api.receipts.get(t.receiptId)).text(), 'one')
  await api.transactions.update(t.id, { ...t, amount: 11, receiptId: undefined })
  assert.equal((await latest()).receiptId, t.receiptId, 'other edits keep it')
  await api.transactions.update(t.id, { ...t, receiptId: await api.receipts.add(photo('two')) })
  assert.equal(await api.receipts.get(t.receiptId), null, 'the replaced photo is gone')
  t = await latest()
  assert.equal(await (await api.receipts.get(t.receiptId)).text(), 'two')
  await api.transactions.delete(t.id)
  assert.equal((await receiptIds()).length, 0)
})

test('photos without a transaction are cleaned up after a day', async () => {
  await putReceipt({ id: '000000010000000000000000', type: 'image/webp', data: new ArrayBuffer(1) })
  const fresh = await api.receipts.add(photo('open form'))
  await api.receipts.sweep()
  assert.deepEqual(await receiptIds(), [fresh])
})

test('profiles are separate from each other', async () => {
  await add({ note: 'home' })
  await api.budgets.create({ categoryId: null, amount: 100, year: 2026, month: 1 })
  const home = await latest()
  const id = await api.profiles.save(null, { name: 'Shop', kind: 'business' })
  await assert.rejects(api.profiles.save(null, { name: 'shop' }), /already/)

  setProfile(id)
  await setUp()
  assert.equal((await api.accounts.list()).length, 1)
  assert.equal((await api.transactions.list()).length, 0)
  await assert.rejects(api.transactions.delete(home.id), /not found/)
  await add({ note: 'stock', receiptId: await api.receipts.add(photo('bill')) })
  await api.budgets.create({ categoryId: null, amount: 900, year: 2026, month: 1 })
  assert.deepEqual((await api.accounts.list()).map((a) => a.balance), [-10])
  await assert.rejects(api.profiles.delete(id), /Switch/)

  setProfile('main')
  assert.deepEqual((await api.transactions.list()).map((t) => t.note), ['home'])
  assert.equal((await api.budgets.list(2026, 1))[0].amount, 100)

  // A backup has every profile and photo
  const all = await readAll()
  const file = await createBackup('password')
  await api.profiles.delete(id)
  assert.equal((await api.profiles.list()).length, 1)
  assert.ok(!(await readAll()).transactions.some((t) => t.note === 'stock'))
  const photos = (await receiptIds()).length
  await replaceAll((await openBackup(file, 'password')).data)
  assert.deepEqual(await readAll(), all)
  assert.equal((await receiptIds()).length, photos + 1)
  setProfile(id)
  assert.equal(await (await api.receipts.get((await latest()).receiptId)).text(), 'bill')
  setProfile()
  assert.equal(getProfile(), 'main')
})

test('places and category styles', async () => {
  await api.places.save(null, { name: 'DMart', location: 'Surat' })
  await assert.rejects(api.places.save(null, { name: 'dmart', location: 'surat' }), /already/)
  await api.places.save(null, { name: 'Zudio', location: '', favorite: true })
  assert.deepEqual((await api.places.list()).map((p) => p.name), ['Zudio', 'DMart'])
  const [a, b] = await api.categories.list('expense')
  await api.categories.style(a.id, { icon: '🍕', color: '#ff0000', isDefault: true })
  await api.categories.style(b.id, { icon: '🚗', color: 'red', isDefault: true })
  const list = await api.categories.list('expense')
  assert.deepEqual(list.filter((c) => c.isDefault).map((c) => c.id), [b.id])
  assert.equal(list.find((c) => c.id === a.id).color, '#ff0000')
  assert.equal(list.find((c) => c.id === b.id).color, '')
  await api.categories.update(a.id, 'Pizza')
  assert.equal((await api.categories.list('expense')).find((c) => c.id === a.id).icon, '🍕')
})

test('finds the details in receipt text', () => {
  const now = '2026-12-25'
  assert.deepEqual(
    parseReceipt('TAX INVOICE\n* DMart Ready *\nRing Road, Surat 395002\nGSTIN: 24AABCA1234F1Z5\nDate: 20/12/2026 18:42\nMilk 2 x 33.00 66.00\nSub Total 1,216.00\nCGST 2.5% 15.20\nGrand Total Rs. 1,246.40\nCash 1300.00\nChange 53.60', now),
    { amount: 1246.4, date: '2026-12-20', merchant: 'DMart Ready' }
  )
  assert.deepEqual(parseReceipt('Cafe Mocha\n12 Dec 2026\nLatte 180.00\nTotal Items 2\nTOTAL\n360.00\nThank you', now), { amount: 360, date: '2026-12-12', merchant: 'Cafe Mocha' })
  assert.deepEqual(parseReceipt('Chai Point\nTea 20.00\nBun 35.50\n2026-13-45 01/01/2030', now), { amount: 35.5, date: null, merchant: 'Chai Point' })
  assert.deepEqual(parseReceipt('', now), { amount: null, date: null, merchant: '' })
})
