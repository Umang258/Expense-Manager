import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { addDays, isDay, nextDay, occurrence, toDay } from '../utils/recurrence.js'
import { startApp } from './setup.js'

let app, alice, bob, rent
const today = toDay(new Date())

before(async () => {
  app = await startApp()
  alice = await app.signup('alice@x.io')
  bob = await app.signup('bob@x.io')
  rent = (await as(alice)('POST', '/categories', { name: 'Rent', type: 'expense' })).body
})
after(() => app?.stop())

const as = (user) => (method, path, body) => app.call(method, path, { token: user.token, body })
const run = (user = alice) => as(user)('POST', '/recurring/run', { today })
const transactions = async (note) => (await as(alice)('GET', '/transactions')).body.filter((t) => t.note === note)
const add = async (fields) =>
  as(alice)('POST', '/recurring', { type: 'expense', amount: 100, categoryId: rent.id, frequency: 'weekly', startDay: today, ...fields })

test('payment days', () => {
  assert.deepEqual([0, 1, 2, 3].map((n) => occurrence('2027-01-31', 'monthly', n)), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'])
  assert.equal(occurrence('2026-11-15', 'monthly', 2), '2027-01-15')
  assert.deepEqual([1, 4].map((n) => occurrence('2028-02-29', 'yearly', n)), ['2029-02-28', '2032-02-29'])
  assert.equal(occurrence('2026-12-28', 'weekly', 1), '2027-01-04')
  assert.equal(nextDay({ startDay: '2026-01-05', endDay: '2026-02-05', frequency: 'monthly', added: 1 }), '2026-02-05')
  assert.equal(nextDay({ startDay: '2026-01-05', endDay: '2026-02-05', frequency: 'monthly', added: 2 }), null)
  assert.equal(isDay('2026-02-30'), false)
})

test('due payments are added once, even from several tabs', async () => {
  const { status, body } = await add({ note: 'milk', startDay: addDays(today, -14) })
  assert.equal(status, 201)
  assert.equal((await transactions('milk')).length, 0)
  const runs = await Promise.all([run(), run(), run(), run()])
  assert.ok(runs.every((r) => r.status === 200))
  assert.deepEqual((await transactions('milk')).map((t) => t.date.slice(0, 10)), [today, addDays(today, -7), addDays(today, -14)])
  assert.equal((await run()).body.created, 0)
  const saved = (await as(alice)('GET', '/recurring')).body.find((r) => r.id === body.id)
  assert.equal(saved.nextDay, addDays(today, 7))
})

test('a deleted transaction does not come back', async () => {
  await add({ note: 'gym' })
  await run()
  const [t] = await transactions('gym')
  assert.equal(t.recurring, true)
  await as(alice)('DELETE', `/transactions/${t.id}`)
  await run()
  assert.equal((await transactions('gym')).length, 0)
})

test('payments stop after the last date', async () => {
  const { body } = await add({ note: 'emi', startDay: addDays(today, -21), endDay: addDays(today, -10) })
  await run()
  assert.equal((await transactions('emi')).length, 2)
  assert.equal((await as(alice)('GET', '/recurring')).body.find((r) => r.id === body.id).nextDay, null)
})

test('future payments wait', async () => {
  await add({ note: 'later', startDay: addDays(today, 1) })
  await run()
  assert.equal((await transactions('later')).length, 0)
})

test('editing and stopping leave existing transactions alone', async () => {
  const { body } = await add({ note: 'net' })
  await run()
  const path = `/recurring/${body.id}`
  const edit = { ...body, amount: 250 }
  assert.equal((await as(bob)('PUT', path, edit)).status, 404)
  assert.equal((await as(alice)('PUT', path, edit)).body.amount, 250)
  assert.equal((await transactions('net'))[0].amount, 100)
  await as(alice)('PUT', `/categories/${rent.id}`, { name: 'Housing' })
  assert.equal((await as(alice)('GET', '/recurring')).body.find((r) => r.id === body.id).categoryName, 'Housing')
  assert.equal((await as(bob)('DELETE', path)).status, 404)
  assert.equal((await as(alice)('DELETE', path)).status, 200)
  assert.equal((await transactions('net')).length, 1)
})

test('invalid details and other users are refused', async () => {
  const bad = [{ amount: -1 }, { amount: 'x' }, { frequency: 'hourly' }, { startDay: '2026-02-30' }, { startDay: addDays(today, -400) }, { endDay: addDays(today, -1) }, { categoryId: { $ne: null } }]
  for (const fields of bad) assert.equal((await add(fields)).status, 400, JSON.stringify(fields))
  assert.equal((await as(bob)('POST', '/recurring', { type: 'expense', amount: 1, categoryId: rent.id, frequency: 'weekly', startDay: today })).status, 400, "someone else's category")
  assert.deepEqual((await as(bob)('GET', '/recurring')).body, [])
  assert.equal((await as(alice)('POST', '/recurring/run', { today: addDays(today, 30) })).status, 400)
})
