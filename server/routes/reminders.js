import { Router } from 'express'
import crypto from 'node:crypto'
import mongoose from 'mongoose'
import User from '../models/User.js'
import { authMiddleware } from '../middleware/auth.js'
import { emailConfigured } from '../services/email.js'
import { isTimeZone, sendReminders, unsubscribeToken } from '../services/reminders.js'

const router = Router()

const available = () => Boolean(emailConfigured && process.env.CRON_SECRET)

function matches(given, expected) {
  const hash = (v) => crypto.createHash('sha256').update(String(v)).digest()
  return crypto.timingSafeEqual(hash(given), hash(expected))
}

// Vercel calls this once a day. See "crons" in vercel.json.
router.get('/run', async (req, res) => {
  const secret = process.env.CRON_SECRET
  if (!secret || !matches(req.headers.authorization, `Bearer ${secret}`)) {
    return res.status(401).json({ error: 'Not allowed' })
  }
  if (!emailConfigured) return res.status(503).json({ error: 'Reminders need SMTP_HOST, SMTP_USER and SMTP_PASS' })
  try {
    const counts = await sendReminders()
    console.log('Reminders:', JSON.stringify(counts))
    res.status(counts.failed ? 500 : 200).json(counts)
  } catch (err) {
    console.error('Reminders failed:', err.message)
    res.status(500).json({ error: err.message })
  }
})

const page = (content) =>
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Expense Manager</title><body style="font-family:sans-serif;max-width:28rem;margin:4rem auto;padding:0 1rem">${content}</body></html>`

function checkLink(req, res, next) {
  const { user, token } = req.query
  const valid = typeof user === 'string' && mongoose.isValidObjectId(user) && matches(token, unsubscribeToken(user))
  if (!valid) return res.status(400).send(page('<p>This link is not valid. You can turn reminders off in Settings.</p>'))
  next()
}

// Mail programs may open links by themselves, so opening it only asks. The button turns reminders off.
router.get('/unsubscribe', checkLink, (req, res) => {
  res.send(page('<h1>Turn off daily reminders?</h1><form method="post"><button style="font-size:1rem;padding:.75rem 1.25rem">Turn off reminders</button></form>'))
})

router.post('/unsubscribe', checkLink, async (req, res) => {
  try {
    await User.updateOne({ _id: req.query.user }, { $set: { 'reminder.enabled': false } })
    res.send(page('<h1>Reminders are off</h1><p>You can turn them on again in Settings.</p>'))
  } catch {
    res.status(500).send(page('<p>Something went wrong. Please try again.</p>'))
  }
})

router.use(authMiddleware)

router.get('/', (req, res) => {
  res.json({ enabled: Boolean(req.user.reminder?.enabled), available: available() })
})

router.put('/', async (req, res) => {
  try {
    const { enabled, timeZone } = req.body
    if (typeof enabled !== 'boolean' || (enabled && !isTimeZone(timeZone))) {
      return res.status(400).json({ error: 'Invalid reminder settings' })
    }
    if (enabled && !available()) return res.status(503).json({ error: 'Reminders are not set up on the server yet' })
    const changes = { 'reminder.enabled': enabled, ...(enabled && { 'reminder.timeZone': timeZone }) }
    await User.updateOne({ _id: req.user._id }, { $set: changes })
    res.json({ enabled, available: available() })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
