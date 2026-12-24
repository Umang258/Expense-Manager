import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { startApp } from './setup.js'

let app, alice, bob

before(async () => {
  app = await startApp()
  alice = await app.signup('alice@x.io')
  bob = await app.signup('bob@x.io')
})
after(() => app?.stop())

const as = (user) => (method, path, body) => app.call(method, path, { token: user.token, body })
const addCategory = async (user, name) => (await as(user)('POST', '/categories', { name, type: 'expense' })).body

test('categories are private', async () => {
  await addCategory(alice, 'Secret')
  assert.deepEqual((await as(bob)('GET', '/categories')).body, [])
})

test('renaming a category updates its transactions and budgets', async () => {
  const cat = await addCategory(alice, 'Fod')
  const ref = { categoryId: cat.id, categoryName: 'Fod' }
  const tx = await as(alice)('POST', '/transactions', { type: 'expense', amount: 5, ...ref, date: '2020-01-02' })
  const budget = await as(alice)('POST', '/budgets', { ...ref, amount: 50 })
  const path = `/categories/${cat.id}`

  assert.equal((await as(bob)('PUT', path, { name: 'Mine' })).status, 404)
  assert.equal((await as(alice)('PUT', path, { name: '  ' })).status, 400)
  assert.equal((await as(alice)('PUT', path, { name: 'secret' })).status, 409, 'name already used')
  assert.equal((await as(alice)('PUT', path, { name: 'fod' })).status, 200, 'can change only the case')
  assert.equal((await as(alice)('PUT', path, { name: ' Snacks ' })).body.name, 'Snacks')

  const find = async (url, id) => (await as(alice)('GET', url)).body.find((x) => x.id === id)
  assert.equal((await find('/transactions', tx.body.id)).categoryName, 'Snacks')
  assert.equal((await find('/budgets', budget.body.id)).categoryName, 'Snacks')

  assert.equal((await as(bob)('DELETE', path)).status, 404)
  assert.equal((await as(alice)('DELETE', path)).status, 200)
  assert.equal(await find('/categories', cat.id), undefined)
  assert.equal(await find('/budgets', budget.body.id), undefined, 'its budget is removed')
  assert.equal((await find('/transactions', tx.body.id)).categoryName, 'Snacks', 'transactions are kept')
  assert.equal((await as(alice)('DELETE', path)).status, 404)
  assert.equal((await as(alice)('DELETE', '/categories/nonsense')).status, 404)
  await as(alice)('DELETE', `/transactions/${tx.body.id}`)
})

test('the same category name cannot be added twice for one type', async () => {
  assert.equal((await as(alice)('POST', '/categories', { name: 'SECRET', type: 'expense' })).status, 409)
  assert.equal((await as(alice)('POST', '/categories', { name: 'Secret', type: 'income' })).status, 201)
})

test('default categories are added once, including Other for both types', async () => {
  assert.equal((await as(bob)('POST', '/seed')).body.added, 15)
  assert.equal((await as(bob)('POST', '/seed')).body.added, 0)
  const list = (await as(bob)('GET', '/categories')).body
  assert.equal(list.filter((c) => c.name === 'Other').length, 2)
})

test('transactions can be managed only by their owner', async () => {
  const cat = await addCategory(alice, 'Food')
  const data = { type: 'expense', amount: 7, categoryId: cat.id, categoryName: 'Food', date: '2026-01-02' }
  assert.equal((await as(alice)('POST', '/transactions', { ...data, amount: -1 })).status, 400)
  const { status, body } = await as(alice)('POST', '/transactions', data)
  assert.equal(status, 201)

  const path = `/transactions/${body.id}`
  assert.deepEqual((await as(bob)('GET', '/transactions')).body, [])
  assert.equal((await as(bob)('PUT', path, { amount: 1 })).status, 404)
  assert.equal((await as(bob)('DELETE', path)).status, 404)
  assert.equal((await as(alice)('PUT', path, { amount: 8 })).body.amount, 8)
  assert.equal((await as(alice)('GET', '/transactions?startDate=2026-01-03')).body.length, 0)
  assert.equal((await as(alice)('DELETE', path)).status, 200)
})

test('a transaction sent twice is saved once', async () => {
  const cat = await addCategory(alice, 'Offline')
  const clientId = 'device-made-id-0001'
  const data = { type: 'expense', amount: 12, categoryId: cat.id, categoryName: 'Offline', date: '2023-01-02', clientId }
  const send = (user, fields) => as(user)('POST', '/transactions', { ...data, ...fields })
  const sent = await Promise.all([send(alice), send(alice), send(alice)])
  assert.ok(sent.every((r) => r.status === 201))
  assert.equal(new Set(sent.map((r) => r.body.id)).size, 1)
  assert.equal((await send(alice, { amount: 15 })).body.id, sent[0].body.id, 'an edit before resending is kept')

  const find = async (user) => (await as(user)('GET', '/transactions')).body.filter((t) => t.clientId === clientId)
  assert.deepEqual((await find(alice)).map((t) => t.amount), [15])
  assert.notEqual((await send(bob)).body.id, sent[0].body.id, 'ids belong to one user')
  assert.equal((await find(alice)).length, 1)
  for (const user of [alice, bob]) await as(user)('DELETE', `/transactions/${(await find(user))[0].id}`)
})

test('invalid transactions are refused, not retried forever', async () => {
  const cat = await addCategory(alice, 'Checks')
  const data = { type: 'expense', amount: 1, categoryId: cat.id, categoryName: 'Checks', date: '2023-01-02' }
  const bad = [{ type: 'x' }, { amount: 'x' }, { date: 'x' }, { date: null }, { categoryId: 'x' }, { categoryName: ' ' }, { clientId: { $ne: null } }, { clientId: 'x' }]
  for (const fields of bad) assert.equal((await as(alice)('POST', '/transactions', { ...data, ...fields })).status, 400, JSON.stringify(fields))
})

test('budgets carry over until changed or removed', async () => {
  const cat = await addCategory(bob, 'Books')
  const ref = { categoryId: cat.id, categoryName: 'Books' }
  const save = (amount, year, month) => as(bob)('POST', '/budgets', { ...ref, amount, year, month })
  const amounts = async (year, month) =>
    (await as(bob)('GET', `/budgets?year=${year}&month=${month}`)).body.map((b) => b.amount)
  await save(100, 2025, 11)
  await save(300, 2026, 2)

  assert.deepEqual(await amounts(2025, 10), [], 'not before it was set')
  assert.deepEqual(await amounts(2025, 11), [100])
  assert.deepEqual(await amounts(2026, 1), [100], 'carries into the next year')
  assert.deepEqual(await amounts(2026, 2), [300])
  assert.deepEqual(await amounts(2027, 1), [300])

  const spend = (date) => as(bob)('POST', '/transactions', { type: 'expense', amount: 40, ...ref, date })
  for (const date of ['2026-02-28', '2026-03-01', '2026-03-31', '2026-04-01']) await spend(date)
  const [march] = (await as(bob)('GET', '/budgets?year=2026&month=3')).body
  assert.equal(march.spent, 80, 'counts only that month, including its first and last day')

  assert.equal((await as(bob)('DELETE', `/budgets/${march.id}`)).status, 200)
  assert.deepEqual(await amounts(2026, 3), [], 'the earlier amount does not come back')
})

test('the overall budget covers every category', async () => {
  const [one, two] = [await addCategory(bob, 'One'), await addCategory(bob, 'Two')]
  const month = '?year=2024&month=5'
  const save = (body) => as(bob)('POST', '/budgets', { year: 2024, month: 5, ...body })
  const overall = await save({ categoryId: null, amount: 100 })
  assert.equal((await save({ categoryId: null, amount: 200 })).body.id, overall.body.id)
  await save({ categoryId: one.id, categoryName: 'One', amount: 500 })
  for (const c of [one, two]) {
    await as(bob)('POST', '/transactions', { type: 'expense', amount: 90, categoryId: c.id, categoryName: c.name, date: '2024-05-10' })
  }
  await as(bob)('POST', '/transactions', { type: 'income', amount: 999, categoryId: one.id, categoryName: 'x', date: '2024-05-10' })

  const list = (await as(bob)('GET', `/budgets${month}`)).body
  assert.deepEqual(list.map((b) => [b.categoryName, b.spent]), [['Total spending', 180], ['One', 90]])
  const alerts = (await as(bob)('GET', `/budgets/alerts${month}`)).body
  assert.deepEqual(alerts.map((a) => [a.categoryName, a.type]), [['Total spending', 'warning']])

  await as(bob)('DELETE', `/categories/${one.id}`)
  assert.deepEqual((await as(bob)('GET', `/budgets${month}`)).body.map((b) => b.categoryName), ['Total spending'])
  assert.equal((await as(alice)('DELETE', `/budgets/${overall.body.id}`)).status, 404)
  assert.equal((await as(bob)('DELETE', `/budgets/${overall.body.id}`)).status, 200)
  for (const categoryId of [undefined, '', 'x', { $ne: null }]) {
    assert.equal((await save({ categoryId, categoryName: 'x', amount: 5 })).status, 400)
  }
})

test('budgets track spending and raise alerts', async () => {
  const cat = await addCategory(alice, 'Travel')
  const budget = { categoryId: cat.id, categoryName: 'Travel' }
  const first = await as(alice)('POST', '/budgets', { ...budget, amount: 50 })
  const second = await as(alice)('POST', '/budgets', { ...budget, amount: 100 })
  assert.equal(first.body.id, second.body.id, 'saving again updates the same budget')

  const spend = (amount) =>
    as(alice)('POST', '/transactions', { type: 'expense', amount, ...budget, date: new Date().toISOString() })
  await spend(85)
  assert.equal((await as(alice)('GET', '/budgets')).body[0].spent, 85)
  assert.equal((await as(alice)('GET', '/budgets/alerts')).body[0].type, 'warning')
  await spend(20)
  assert.equal((await as(alice)('GET', '/budgets/alerts')).body[0].type, 'exceeded')
  assert.deepEqual((await as(bob)('GET', '/budgets')).body, [])
  assert.equal((await as(bob)('DELETE', `/budgets/${first.body.id}`)).status, 404)
  assert.equal((await as(alice)('DELETE', `/budgets/${first.body.id}`)).status, 200)
})
