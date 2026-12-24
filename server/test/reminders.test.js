import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import { SMTPServer } from 'smtp-server'
import { startApp } from './setup.js'

const SECRET = 'cron-secret-for-tests'
const mails = []
let refuseMail = false
let app, smtp, amy, ben

before(async () => {
  smtp = new SMTPServer({
    onAuth: (auth, session, done) => done(null, { user: auth.username }),
    onData(stream, session, done) {
      let raw = ''
      stream.on('data', (chunk) => (raw += chunk))
      stream.on('end', () => {
        if (refuseMail) return done(new Error('refused'))
        mails.push({ to: session.envelope.rcptTo[0].address, text: raw.replace(/=\r\n/g, '').replace(/=3D/g, '=') })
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
    CRON_SECRET: SECRET,
    NODE_TLS_REJECT_UNAUTHORIZED: '0', // the fake mail server has a self-signed certificate
  })
  app = await startApp()
  amy = await app.signup('amy@example.com')
  ben = await app.signup('ben@example.com')
})

after(async () => {
  await app?.stop()
  smtp?.close()
})

beforeEach(async () => {
  mails.length = 0
  refuseMail = false
  await app.collection('users').updateMany({}, { $unset: { reminder: 1 } })
  await app.collection('transactions').deleteMany({})
})

const run = (token = SECRET) => app.call('GET', '/reminders/run', { token })
const set = (user, enabled, timeZone = 'Asia/Kolkata') =>
  app.call('PUT', '/reminders', { token: user.token, body: { enabled, timeZone } })
const enabled = async (user) => (await app.call('GET', '/reminders', { token: user.token })).body.enabled
const dateIn = (timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone }).format()

test('reminders are off until turned on, and sent once a day', async () => {
  assert.equal(await enabled(amy), false)
  assert.deepEqual((await run()).body, { sent: 0, skipped: 0, failed: 0 })
  assert.equal((await set(amy, true)).status, 200)

  const runs = await Promise.all([run(), run(), run()])
  assert.equal(runs.reduce((n, r) => n + r.body.sent, 0), 1, 'overlapping runs send one email')
  assert.deepEqual(mails.map((m) => m.to), ['amy@example.com'])

  await app.collection('users').updateOne({ email: 'amy@example.com' }, { $set: { 'reminder.lastSentOn': '2020-01-01' } })
  assert.equal((await run()).body.sent, 1, 'sent again on another day')
  await set(amy, false)
  await app.collection('users').updateOne({ email: 'amy@example.com' }, { $set: { 'reminder.lastSentOn': null } })
  assert.equal((await run()).body.sent, 0)
})

test('no reminder when something was added today, in the time zone of the user', async () => {
  // These two are always on different dates
  const [east, west] = ['Pacific/Kiritimati', 'Pacific/Pago_Pago']
  await set(amy, true, east)
  await set(ben, true, west)
  const cat = (await app.call('POST', '/categories', { token: amy.token, body: { name: 'Food', type: 'expense' } })).body
  for (const user of [amy, ben]) {
    const body = { type: 'expense', amount: 5, categoryId: cat.id, categoryName: 'Food', date: dateIn(east) }
    assert.equal((await app.call('POST', '/transactions', { token: user.token, body })).status, 201)
  }
  assert.deepEqual((await run()).body, { sent: 1, skipped: 1, failed: 0 })
  assert.equal(mails[0].to, 'ben@example.com')

  await app.collection('transactions').updateMany({}, { $set: { recurringKey: 'auto' } }).catch(() => {})
  await app.collection('transactions').deleteMany({ recurringKey: { $exists: false } })
  assert.equal((await run()).body.sent, 1, 'an automatic payment does not count')
})

test('a failed email is reported and can be sent later', async () => {
  await set(amy, true)
  refuseMail = true
  const failed = await run()
  assert.equal(failed.status, 500)
  assert.equal(failed.body.failed, 1)
  refuseMail = false
  assert.equal((await run()).body.sent, 1)
})

test('only Vercel can start a run', async () => {
  await set(amy, true)
  for (const token of [undefined, 'wrong', amy.token]) assert.equal((await run(token ?? '')).status, 401)
  delete process.env.CRON_SECRET
  try {
    assert.equal((await run('undefined')).status, 401)
    assert.equal((await set(ben, true)).status, 503)
    assert.equal((await set(amy, false)).status, 200, 'can still be turned off')
  } finally {
    process.env.CRON_SECRET = SECRET
  }
  assert.equal(mails.length, 0)
})

test('the link in the email turns reminders off for that user only', async () => {
  await set(amy, true)
  await set(ben, true)
  await run()
  const mail = mails.find((m) => m.to === 'amy@example.com')
  assert.match(mail.text, /List-Unsubscribe-Post: List-Unsubscribe=One-Click/)
  const link = new URL(mail.text.match(/https:\/\/app\.example\/api\/reminders\/unsubscribe\?[^\s>]+/)[0])
  const open = async (method, search = link.search) => {
    // app.call expects JSON, and this is a page
    const res = await fetch(`${app.base}/reminders/unsubscribe${search}`, { method })
    return { status: res.status, text: await res.text() }
  }
  assert.match((await open('GET')).text, /Turn off/)
  assert.equal(await enabled(amy), true, 'opening the link changes nothing')

  const forBen = new URLSearchParams(link.search)
  forBen.set('user', ben.id)
  for (const bad of [`?${forBen}`, '', '?user=x&token=y', '?user[$ne]=x&token=y']) assert.equal((await open('POST', bad)).status, 400)
  assert.equal((await open('POST')).status, 200)
  assert.deepEqual([await enabled(amy), await enabled(ben)], [false, true])
  assert.equal((await app.call('GET', '/transactions', { token: link.searchParams.get('token') })).status, 401)
})

test('invalid settings are refused', async () => {
  for (const body of [{}, { enabled: 'yes' }, { enabled: true }, { enabled: true, timeZone: 'Mars/Base' }, { enabled: true, timeZone: { $ne: 1 } }]) {
    assert.equal((await app.call('PUT', '/reminders', { token: amy.token, body })).status, 400)
  }
  assert.equal((await app.call('GET', '/reminders')).status, 401)
})
