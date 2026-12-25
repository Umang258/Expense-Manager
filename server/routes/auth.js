import { Router } from 'express'
import crypto from 'crypto'
import { ipKeyGenerator, rateLimit } from 'express-rate-limit'
import User from '../models/User.js'
import { authMiddleware } from '../middleware/auth.js'
import { MongoRateLimitStore } from '../config/rateLimitStore.js'
import { emailConfigured, resetLink, sendPasswordResetEmail } from '../services/email.js'
import { log, sendError } from '../utils/log.js'
import { endSession, keepSession, startSession } from '../utils/session.js'

const router = Router()
const MIN_PASSWORD_LENGTH = 6
const RESET_TOKEN_LIFETIME = 60 * 60 * 1000
const RESET_EMAIL_COOLDOWN = 60 * 1000

// Only the hash is stored, so reading the database does not reveal usable tokens
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex')

// Rejects objects such as { $ne: null } that would act as MongoDB query operators
const isText = (v) => typeof v === 'string' && v.length > 0

const limiter = (store, limit) =>
  rateLimit({
    store,
    limit,
    windowMs: 15 * 60 * 1000,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many attempts. Please try again later.' },
  })

const loginStore = new MongoRateLimitStore('login')
const loginLimiter = limiter(loginStore, 10)
const signupLimiter = limiter(new MongoRateLimitStore('signup'), 20)
const forgotLimiter = limiter(new MongoRateLimitStore('forgot'), 5)
const resetLimiter = limiter(new MongoRateLimitStore('reset'), 10)

router.post('/signup', signupLimiter, async (req, res) => {
  try {
    const { email, password, name } = req.body
    if (!isText(email) || !isText(password)) {
      return res.status(400).json({ error: 'Email and password are required' })
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` })
    }
    const existing = await User.findOne({ email: email.toLowerCase() })
    if (existing) {
      return res.status(400).json({ error: 'Email already registered' })
    }
    const user = await User.create({
      email: email.toLowerCase(),
      password,
      name: name || email.split('@')[0],
    })
    startSession(res, user._id)
    res.status(201).json({ user: { id: user._id, email: user.email, name: user.name } })
  } catch (err) {
    sendError(req, res, err)
  }
})

router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { email, password } = req.body
    if (!isText(email) || !isText(password)) {
      return res.status(400).json({ error: 'Email and password are required' })
    }
    const user = await User.findOne({ email: email.toLowerCase() })
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' })
    }
    const valid = await user.comparePassword(password)
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' })
    }
    // Only failed logins count. Done before replying, as Vercel may pause the function afterwards.
    await loginStore.decrement(ipKeyGenerator(req.ip))
    startSession(res, user._id)
    res.json({ user: { id: user._id, email: user.email, name: user.name } })
  } catch (err) {
    sendError(req, res, err)
  }
})

router.post('/logout', (req, res) => {
  endSession(res)
  res.json({ success: true })
})

// Lets people who signed in before the cookie was used stay signed in
router.post('/session', authMiddleware, (req, res) => {
  keepSession(res, req.session)
  res.json({ success: true })
})

router.post('/forgot-password', forgotLimiter, async (req, res) => {
  try {
    const { email } = req.body
    if (!isText(email)) return res.status(400).json({ error: 'Email is required' })
    const logOnly = !emailConfigured && process.env.NODE_ENV === 'development'
    if (!emailConfigured && !logOnly) {
      log('error', 'email not set up', { needs: 'SMTP_HOST, SMTP_USER and SMTP_PASS' })
      return res.status(503).json({ error: 'Password reset is not available right now' })
    }
    const done = { message: 'If that email exists, a reset link has been sent' }
    const user = await User.findOne({ email: email.toLowerCase() })
    if (!user) return res.json(done)
    // A link sent moments ago still works, so don't flood the inbox with more
    const issuedAt = user.resetTokenExpiry ? user.resetTokenExpiry.getTime() - RESET_TOKEN_LIFETIME : 0
    if (Date.now() - issuedAt < RESET_EMAIL_COOLDOWN) return res.json(done)

    const token = crypto.randomBytes(32).toString('hex')
    user.resetToken = hashToken(token)
    user.resetTokenExpiry = Date.now() + RESET_TOKEN_LIFETIME
    await user.save({ validateBeforeSave: false })
    // The token must never be returned in the response
    if (logOnly) {
      console.log(`Password reset link: ${resetLink(token)}`)
      return res.json(done)
    }
    try {
      await sendPasswordResetEmail(user.email, token)
    } catch (err) {
      log('error', 'password reset email failed', { message: err.message })
      // Clear the token so the user can try again straight away
      user.resetToken = null
      user.resetTokenExpiry = null
      await user.save({ validateBeforeSave: false })
    }
    res.json(done)
  } catch (err) {
    sendError(req, res, err)
  }
})

router.post('/reset-password', resetLimiter, async (req, res) => {
  try {
    const { token, newPassword } = req.body
    if (!isText(token) || !isText(newPassword)) return res.status(400).json({ error: 'Token and new password are required' })
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` })
    }
    const user = await User.findOne({
      resetToken: hashToken(token),
      resetTokenExpiry: { $gt: Date.now() },
    })
    if (!user) return res.status(400).json({ error: 'Invalid or expired reset token' })
    user.password = newPassword
    // Whole seconds, to match the time stored in login tokens
    user.passwordChangedAt = Math.floor(Date.now() / 1000) * 1000
    user.resetToken = null
    user.resetTokenExpiry = null
    await user.save()
    res.json({ message: 'Password reset successful' })
  } catch (err) {
    sendError(req, res, err)
  }
})

export default router
