import crypto from 'node:crypto'
import { JWT_SECRET } from '../config/env.js'
import Transaction from '../models/Transaction.js'
import User from '../models/User.js'
import { log } from '../utils/log.js'
import { sendReminderEmail } from './email.js'

const AT_ONCE = 5

// Lets the link in an email turn reminders off without signing in, and nothing else
export const unsubscribeToken = (userId) =>
  crypto.createHmac('sha256', JWT_SECRET).update(`unsubscribe:${userId}`).digest('hex')

export function isTimeZone(value) {
  if (typeof value !== 'string' || !value) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: value })
    return true
  } catch {
    return false
  }
}

// The date where the user is, such as 2026-01-31
function localDate(timeZone) {
  const parts = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts()
  const get = (type) => parts.find((p) => p.type === type).value
  return `${get('year')}-${get('month')}-${get('day')}`
}

async function remind(user) {
  const today = localDate(user.reminder.timeZone || 'UTC')
  // Payments added automatically don't mean the user has written anything down
  const added = await Transaction.exists({ userId: user._id, date: new Date(today), recurringKey: null })
  if (added) return 'skipped'

  // Marked before sending, because Vercel sometimes starts the same run twice
  const claimed = await User.updateOne(
    { _id: user._id, 'reminder.enabled': true, 'reminder.lastSentOn': { $ne: today } },
    { $set: { 'reminder.lastSentOn': today } }
  )
  if (claimed.modifiedCount === 0) return 'skipped'
  try {
    await sendReminderEmail(user.email, { userId: String(user._id), token: unsubscribeToken(user._id) })
    return 'sent'
  } catch (err) {
    await User.updateOne({ _id: user._id }, { $set: { 'reminder.lastSentOn': null } })
    throw err
  }
}

export async function sendReminders() {
  const users = await User.find({ 'reminder.enabled': true }).select('email reminder').lean()
  const counts = { sent: 0, skipped: 0, failed: 0 }
  for (let i = 0; i < users.length; i += AT_ONCE) {
    const results = await Promise.allSettled(users.slice(i, i + AT_ONCE).map(remind))
    for (const r of results) {
      if (r.status === 'rejected') log('error', 'reminder email failed', { message: r.reason.message })
      counts[r.status === 'rejected' ? 'failed' : r.value]++
    }
  }
  return counts
}
