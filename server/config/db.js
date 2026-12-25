import mongoose from 'mongoose'
import { log } from '../utils/log.js'

let pending = null

async function connect() {
  try {
    if (process.env.VERCEL && !process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set')
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/expense-manager', {
      serverSelectionTimeoutMS: 8000,
    })
    log('info', 'database connected')
  } catch (err) {
    log('error', 'database connection failed', { message: err.message })
    throw err
  }
}

// Reuses the open connection, and shares one attempt between simultaneous requests
export async function connectDB() {
  if (mongoose.connection.readyState === 1) return
  pending ??= connect().finally(() => {
    pending = null
  })
  await pending
}
