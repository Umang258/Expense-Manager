// Gives each user a private copy of every shared category they have used,
// and points their transactions and budgets at that copy.
//
//   npm run migrate:categories             preview only, changes nothing
//   npm run migrate:categories -- --apply  make the changes
//
// The old shared categories are kept in the database, but the app no longer
// shows them. The script is safe to run again if it is interrupted.
import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDB } from '../config/db.js'
import Category from '../models/Category.js'
import Transaction from '../models/Transaction.js'
import Budget from '../models/Budget.js'

const apply = process.argv.includes('--apply')

await connectDB()
try {
  const shared = await Category.collection.find({ userId: { $exists: false } }).toArray()
  let copies = 0
  let unused = 0

  for (const { _id, name, type, createdAt, updatedAt } of shared) {
    const userIds = new Map()
    for (const Model of [Transaction, Budget]) {
      for (const id of await Model.distinct('userId', { categoryId: _id })) userIds.set(String(id), id)
    }
    if (userIds.size === 0) unused++

    for (const userId of userIds.values()) {
      copies++
      if (!apply) continue
      // migratedFrom lets a repeat run find the copy instead of making another
      const key = { userId, migratedFrom: _id }
      await Category.collection.updateOne(
        key,
        { $setOnInsert: { name, type, createdAt, updatedAt } },
        { upsert: true }
      )
      const copy = await Category.collection.findOne(key)
      const change = [{ userId, categoryId: _id }, { categoryId: copy._id }, { timestamps: false }]
      await Transaction.updateMany(...change)
      await Budget.updateMany(...change)
    }
  }

  console.log(`${apply ? 'Created' : 'Would create'} ${copies} private categories from ${shared.length} shared ones.`)
  console.log(`${unused} shared categories have no transactions or budgets, so they get no copy.`)
  if (!apply) console.log('Preview only. Back up the database, then run again with --apply.')
} finally {
  await mongoose.disconnect()
}
