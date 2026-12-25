import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { SMTPServer } from 'smtp-server'
import { startApp } from './setup.js'

const mails = []
let refuseMail = false
let app, smtp

before(async () => {
  smtp = new SMTPServer({
    onAuth: (auth, session, done) => done(null, { user: auth.username }),
    onData(stream, session, done) {
      let raw = ''
      stream.on('data', (chunk) => (raw += chunk))
      stream.on('end', () => {
        if (refuseMail) return done(new Error('refused'))
        const text = raw.replace(/=\r\n/g, '').replace(/=3D/g, '=')
        mails.push({ to: session.envelope.rcptTo[0].address, secure: session.secure, text })
        done()
      })
    },
  })
  await new Promise((resolve) => smtp.listen(0, '127.0.0.1', resolve))
  Object.assign(process.env, {
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: String(smtp.server.address().port),
    SMTP_USER: 'app@example.com',
    SMTP_PASS: 'test',
    NODE_TLS_REJECT_UNAUTHORIZED: '0', // the fake mail server has a self-signed certificate
  })
  app = await startApp()
})

after(async () => {
  await app?.stop()
  smtp?.close()
})

const login = (email, password, ip) => app.call('POST', '/auth/login', { body: { email, password }, ip })
const forgot = (email) => app.call('POST', '/auth/forgot-password', { body: { email } })
const reset = (token, newPassword) => app.call('POST', '/auth/reset-password', { body: { token, newPassword } })
const tokenFrom = (mail) => mail.text.match(/https:\/\/app\.example\/reset-password#token=([0-9a-f]{64})/)[1]

test('signup and login', async () => {
  assert.equal((await app.call('POST', '/auth/signup', { body: { email: 'a@x.io', password: '12345' } })).status, 400)
  const user = await app.signup('A@x.io')
  assert.equal(user.email, 'a@x.io')
  assert.equal((await login('a@x.io', 'secret1')).status, 200)
  assert.equal((await login('a@x.io', 'wrong')).status, 401)
  assert.equal((await login({ $ne: null }, 'secret1')).status, 400)
  assert.match((await app.collection('users').findOne({ email: 'a@x.io' })).password, /^\$2/)
})

test('protected routes need a valid token', async () => {
  assert.equal((await app.call('GET', '/transactions')).status, 401)
  assert.equal((await app.call('GET', '/transactions', { token: 'bad' })).status, 401)
})

test('login is limited by failed attempts, using counts stored in the database', async () => {
  await app.signup('limit@x.io')
  const ip = app.randomIp()
  for (let i = 0; i < 12; i++) assert.equal((await login('limit@x.io', 'secret1', ip)).status, 200)
  // Sent together, to show that simultaneous attempts are all counted
  const results = await Promise.all(Array.from({ length: 15 }, () => login('limit@x.io', 'wrong', ip)))
  assert.equal(results.filter((r) => r.status === 401).length, 10)
  assert.equal(results.filter((r) => r.status === 429).length, 5)
  assert.equal((await login('limit@x.io', 'secret1', ip)).status, 429)
  assert.equal((await login('limit@x.io', 'secret1')).status, 200, 'other visitors are not affected')
  assert.ok((await app.collection('ratelimits').findOne({ _id: `login:${ip}` })).hits >= 15)
})

test('limit counts are shared between instances and restart after the window', async () => {
  const { MongoRateLimitStore } = await import('../config/rateLimitStore.js')
  const [one, two] = [new MongoRateLimitStore('t'), new MongoRateLimitStore('t')]
  one.init({ windowMs: 60000 })
  two.init({ windowMs: 60000 })
  assert.equal((await one.increment('k')).totalHits, 1)
  assert.equal((await two.increment('k')).totalHits, 2)
  await one.decrement('k')
  assert.equal((await two.increment('k')).totalHits, 2)
  await app.collection('ratelimits').updateOne({ _id: 't:k' }, { $set: { resetAt: new Date(Date.now() - 1) } })
  const restarted = await one.increment('k')
  assert.equal(restarted.totalHits, 1)
  assert.ok(restarted.resetTime > new Date())
  const indexes = await app.collection('ratelimits').indexes()
  assert.ok(indexes.some((i) => i.key.resetAt && i.expireAfterSeconds === 0), 'old counts are deleted')
})

test('password reset', async () => {
  const user = await app.signup('reset@x.io')
  const known = await forgot('reset@x.io')
  const unknown = await forgot('nobody@x.io')
  assert.deepEqual([known.status, known.body], [unknown.status, unknown.body], 'does not reveal which emails have accounts')
  assert.equal('resetToken' in known.body, false)
  await forgot('reset@x.io')
  assert.equal(mails.length, 1, 'a repeat request does not send another email')
  assert.equal(mails[0].to, 'reset@x.io')
  assert.equal(mails[0].secure, true)

  const token = tokenFrom(mails[0])
  const { resetToken: stored } = await app.collection('users').findOne({ email: 'reset@x.io' })
  assert.equal((await reset({ $ne: null }, 'hacked1')).status, 400)
  assert.equal((await reset(stored, 'hacked1')).status, 400, 'the stored hash is not a usable token')
  assert.equal((await reset(token, '12345')).status, 400)

  // Login tokens store whole seconds, so make sure the reset lands in a later one
  await new Promise((resolve) => setTimeout(resolve, 1100))
  assert.equal((await reset(token, 'changed1')).status, 200)
  assert.equal((await reset(token, 'again11')).status, 400, 'a link works once')
  assert.equal((await app.call('GET', '/categories', { token: user.token })).status, 401, 'old sessions end')
  assert.equal((await login('reset@x.io', 'secret1')).status, 401)
  assert.equal((await login('reset@x.io', 'changed1')).status, 200)
})

test('expired reset links are refused', async () => {
  await app.signup('late@x.io')
  await forgot('late@x.io')
  await app.collection('users').updateOne({ email: 'late@x.io' }, { $set: { resetTokenExpiry: new Date(Date.now() - 1) } })
  assert.equal((await reset(tokenFrom(mails.at(-1)), 'changed1')).status, 400)
})

test('a failed email can be retried straight away', async () => {
  await app.signup('retry@x.io')
  refuseMail = true
  assert.equal((await forgot('retry@x.io')).status, 200)
  refuseMail = false
  const count = mails.length
  await forgot('retry@x.io')
  assert.equal(mails.length, count + 1)
})
