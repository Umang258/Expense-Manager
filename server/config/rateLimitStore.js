import mongoose from 'mongoose'

const schema = new mongoose.Schema({
  _id: String,
  hits: { type: Number, required: true },
  resetAt: { type: Date, required: true },
})

// MongoDB deletes each record once its window has passed
schema.index({ resetAt: 1 }, { expireAfterSeconds: 0 })

const RateLimit = mongoose.model('RateLimit', schema)

// Keeps express-rate-limit counts in MongoDB, so all server instances share them
export class MongoRateLimitStore {
  localKeys = false

  constructor(name) {
    this.prefix = `${name}:`
  }

  init({ windowMs }) {
    this.windowMs = windowMs
  }

  async increment(key) {
    const now = new Date()
    const active = { $gt: ['$resetAt', now] }
    // One atomic step, so simultaneous attempts are all counted
    const update = () =>
      RateLimit.collection.findOneAndUpdate(
        { _id: this.prefix + key },
        [
          {
            $set: {
              hits: { $cond: [active, { $add: ['$hits', 1] }, 1] },
              resetAt: { $cond: [active, '$resetAt', new Date(now.getTime() + this.windowMs)] },
            },
          },
        ],
        { upsert: true, returnDocument: 'after' }
      )

    let record
    try {
      record = await update()
    } catch (err) {
      // Two first attempts raced to create the record. It exists now, so try again.
      if (err.code !== 11000) throw err
      record = await update()
    }
    return { totalHits: record.hits, resetTime: record.resetAt }
  }

  async decrement(key) {
    await RateLimit.collection.updateOne({ _id: this.prefix + key, hits: { $gt: 0 } }, { $inc: { hits: -1 } })
  }

  async resetKey(key) {
    await RateLimit.collection.deleteOne({ _id: this.prefix + key })
  }
}
