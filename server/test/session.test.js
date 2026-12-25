import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import jwt from 'jsonwebtoken'
import { startApp } from './setup.js'

let app
before(async () => {
  app = await startApp()
})
after(() => app?.stop())

test('the sign-in is a cookie that scripts and other sites cannot use', async () => {
  const res = await app.call('POST', '/auth/signup', { body: { email: 'a@x.io', password: 'secret1' } })
  assert.deepEqual(Object.keys(res.body), ['user'], 'the token is not in the reply')
  const cookie = res.headers.get('set-cookie')
  assert.match(cookie, /^__Host-session=/)
  for (const part of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', 'Max-Age=604800']) assert.ok(cookie.includes(part), part)

  const own = cookie.split(';')[0]
  assert.equal((await app.call('GET', '/transactions', { cookie: `other=1; ${own}` })).status, 200)
  assert.equal((await app.call('GET', '/transactions', { cookie: `${own}x` })).status, 401)
  assert.equal((await app.call('GET', '/transactions', { cookie: own, token: 'undefined' })).status, 200, 'an older open tab keeps working')
  const out = await app.call('POST', '/auth/logout', { cookie: own })
  assert.match(out.headers.get('set-cookie'), /^__Host-session=;.*Expires=Thu, 01 Jan 1970/)
})

test('a token from an earlier version moves to the cookie, and does not last longer', async () => {
  const user = await app.signup('b@x.io')
  const old = jwt.sign({ userId: user.id }, 'test-secret', { expiresIn: 3600 })
  const res = await app.call('POST', '/auth/session', { token: old })
  assert.equal(res.status, 200)
  const cookie = res.headers.get('set-cookie')
  assert.ok(cookie.startsWith(`__Host-session=${old};`))
  const left = new Date(cookie.match(/Expires=([^;]+)/)[1]) - Date.now()
  assert.ok(left > 3500e3 && left <= 3601e3, String(left))
  assert.equal((await app.call('POST', '/auth/session', { token: 'bad' })).status, 401)
})

test('errors do not reveal how the server works, and replies are not stored', async () => {
  const user = await app.signup('c@x.io')
  const list = await app.call('GET', '/transactions', user)
  assert.equal(list.headers.get('cache-control'), 'no-store')
  assert.equal(list.headers.get('x-powered-by'), null)
  assert.equal(list.headers.get('access-control-allow-origin'), null)
  const bad = await app.call('PUT', '/transactions/not-an-id', { ...user, body: { amount: 1 } })
  assert.deepEqual([bad.status, bad.body.error], [400, 'Some of the details are not valid'])
  const broken = await app.call('POST', '/auth/login', { body: { email: 'c@x.io', password: 'x'.repeat(200000) } })
  assert.deepEqual([broken.status, broken.body.error], [413, 'The request could not be read'])
  assert.equal((await app.call('GET', '/nothing')).status, 404)
  const health = await app.call('GET', '/health')
  assert.equal(health.body.ok, true)
  assert.equal(typeof health.body.databaseMs, 'number')
})

test('log lines have no ids, tokens or queries', async () => {
  const lines = []
  const original = console.log
  process.env.LOG_LEVEL = ''
  const loud = await import(`../utils/log.js?${Date.now()}`)
  process.env.LOG_LEVEL = 'silent'
  console.log = (line) => lines.push(line)
  try {
    const res = { statusCode: 200, end: () => 'sent' }
    loud.requestLog({ headers: { 'x-vercel-id': 'bom1::1' }, method: 'GET', originalUrl: '/api/budgets/65a1b2c3d4e5f60718293a4b?token=secret' }, res, () => {})
    assert.equal(res.end(), 'sent')
  } finally {
    console.log = original
  }
  const line = JSON.parse(lines[0])
  assert.equal(line.path, '/api/budgets/:id')
  assert.equal(typeof line.ms, 'number')
  assert.ok(!lines[0].includes('secret'))
})
