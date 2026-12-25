import { randomInt } from 'node:crypto'
import { MongoMemoryServer } from 'mongodb-memory-server-core'
import mongoose from 'mongoose'

export async function startMongo() {
  const mongo = await MongoMemoryServer.create()
  // Set before the app is imported, because it reads these at startup
  Object.assign(process.env, {
    MONGODB_URI: mongo.getUri('test'),
    JWT_SECRET: 'test-secret',
    LOG_LEVEL: 'silent',
    VERCEL: '1', // trust X-Forwarded-For, so each test client can have its own IP
    APP_URL: 'https://app.example/',
  })
  return mongo
}

export async function startApp() {
  const mongo = await startMongo()
  const { default: app } = await import('../app.js')
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const base = `http://127.0.0.1:${server.address().port}/api`

  const randomIp = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`

  async function call(method, path, { token, cookie, body, ip = randomIp() } = {}) {
    const res = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': ip,
        ...(cookie && { Cookie: cookie }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
    })
    return { status: res.status, body: await res.json(), headers: res.headers }
  }

  async function signup(email, password = 'secret1') {
    const res = await call('POST', '/auth/signup', { body: { email, password } })
    const cookie = res.headers.get('set-cookie')?.split(';')[0]
    return { ...res.body.user, cookie, token: cookie?.split('=')[1] }
  }

  async function stop() {
    server.closeAllConnections()
    server.close()
    await mongoose.disconnect()
    await mongo.stop()
  }

  return { base, call, signup, stop, randomIp, collection: (name) => mongoose.connection.db.collection(name) }
}
