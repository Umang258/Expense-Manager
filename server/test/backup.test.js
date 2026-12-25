import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { startMongo } from './setup.js'

let mongo, folder, db
const PASSWORD = 'a long test password'
before(async () => {
  mongo = await startMongo()
  folder = await mkdtemp(path.join(tmpdir(), 'backup-'))
  await mongoose.connect(process.env.MONGODB_URI)
  db = mongoose.connection.db
})
after(async () => {
  await mongoose.disconnect()
  await mongo?.stop()
  await rm(folder, { recursive: true, force: true })
})

const run = (script, args, env = {}) =>
  new Promise((resolve) => {
    const file = fileURLToPath(new URL(`../scripts/${script}.js`, import.meta.url))
    execFile(process.execPath, [file, ...args], { env: { ...process.env, BACKUP_PASSWORD: PASSWORD, ...env } }, (err, out, error) => resolve({ code: err?.code ?? 0, out, error }))
  })

test('the whole database can be backed up and restored', async () => {
  const user = { _id: new mongoose.Types.ObjectId(), email: 'a@x.io', createdAt: new Date() }
  const entry = { _id: new mongoose.Types.ObjectId(), userId: user._id, amount: 10.1, note: 'chai ☕' }
  await db.collection('users').insertOne(user)
  await db.collection('transactions').insertOne(entry)
  await db.collection('ratelimits').insertOne({ _id: 'login:1', hits: 1 })
  // More than are kept, and a file that isn't ours
  for (let i = 1; i <= 15; i++) await writeFile(path.join(folder, `expense-manager-2020-01-${String(i).padStart(2, '0')}T000000.backup`), '')
  await writeFile(path.join(folder, 'mine.txt'), '')

  const made = await run('backup', [folder])
  assert.equal(made.code, 0, made.error)
  const files = await readdir(folder)
  assert.equal(files.filter((f) => f.endsWith('.backup')).length, 14)
  assert.ok(files.includes('mine.txt'))
  const file = path.join(folder, files.filter((f) => f.endsWith('.backup')).sort().at(-1))
  assert.ok(!(await readFile(file)).includes('a@x.io'))

  const target = { RESTORE_MONGODB_URI: mongo.getUri('fresh') }
  assert.match((await run('restore', [file], target)).out, /Preview only/)
  const fresh = mongoose.connection.useDb('fresh').db
  assert.equal(await fresh.collection('users').countDocuments(), 0)
  assert.equal((await run('restore', [file, '--apply'], { ...target, BACKUP_PASSWORD: 'wrong' })).code, 1)
  const restored = await run('restore', [file, '--apply'], target)
  assert.equal(restored.code, 0, restored.error)
  assert.deepEqual(await fresh.collection('users').findOne(), user)
  assert.deepEqual(await fresh.collection('transactions').findOne(), entry)
  assert.equal(await fresh.collection('ratelimits').countDocuments(), 0)
  assert.match((await run('restore', [file, '--apply'], target)).error, /not empty/)
})
