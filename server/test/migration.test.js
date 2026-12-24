import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { after, before, test } from 'node:test'
import mongoose from 'mongoose'
import { startMongo } from './setup.js'

let mongo
before(async () => {
  mongo = await startMongo()
  await mongoose.connect(process.env.MONGODB_URI)
})
after(async () => {
  await mongoose.disconnect()
  await mongo?.stop()
})

const script = fileURLToPath(new URL('../scripts/migrate-categories.js', import.meta.url))
const migrate = (...args) => promisify(execFile)(process.execPath, [script, ...args])

test('shared categories become private copies', async () => {
  const collection = (name) => mongoose.connection.db.collection(name)
  const dump = async () =>
    JSON.stringify(await Promise.all(['categories', 'transactions', 'budgets'].map((n) => collection(n).find().toArray())))
  const [alice, bob] = [new mongoose.Types.ObjectId(), new mongoose.Types.ObjectId()]
  const { insertedIds: ids } = await collection('categories').insertMany([
    { name: 'Food', type: 'expense' },
    { name: 'Unused', type: 'expense' },
  ])
  await collection('transactions').insertMany([
    { userId: alice, categoryId: ids[0], amount: 1 },
    { userId: bob, categoryId: ids[0], amount: 2 },
  ])
  await collection('budgets').insertOne({ userId: alice, categoryId: ids[0], amount: 10 })

  const original = await dump()
  await migrate()
  assert.equal(await dump(), original, 'the preview changes nothing')

  await migrate('--apply')
  const copy = await collection('categories').findOne({ userId: alice })
  const bobCopy = await collection('categories').findOne({ userId: bob })
  assert.equal(copy.name, 'Food')
  assert.notDeepEqual(copy._id, bobCopy._id)
  assert.deepEqual((await collection('transactions').findOne({ userId: alice })).categoryId, copy._id)
  assert.deepEqual((await collection('budgets').findOne({ userId: alice })).categoryId, copy._id)
  assert.equal(await collection('categories').countDocuments({ userId: { $exists: false } }), 2, 'originals are kept')

  const migrated = await dump()
  await migrate('--apply')
  assert.equal(await dump(), migrated, 'running it again changes nothing')
})
