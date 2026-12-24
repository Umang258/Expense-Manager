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
