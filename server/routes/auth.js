import { Router } from 'express'
import jwt from 'jsonwebtoken'
import crypto from 'crypto'
import { rateLimit } from 'express-rate-limit'
import User from '../models/User.js'
import { JWT_SECRET } from '../config/env.js'

const router = Router()
const MIN_PASSWORD_LENGTH = 6

// Rejects objects such as { $ne: null } that would act as MongoDB query operators
const isText = (v) => typeof v === 'string' && v.length > 0

const limiter = (options) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many attempts. Please try again later.' },
    ...options,
  })

const loginLimiter = limiter({ limit: 10, skipSuccessfulRequests: true })
const signupLimiter = limiter({ limit: 20 })
const forgotLimiter = limiter({ limit: 5 })
const resetLimiter = limiter({ limit: 10 })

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
    const token = jwt.sign({ userId: user._id }, JWT_SECRET, { expiresIn: '7d' })
    res.status(201).json({
      user: { id: user._id, email: user.email, name: user.name },
      token,
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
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
    const token = jwt.sign({ userId: user._id }, JWT_SECRET, { expiresIn: '7d' })
    res.json({
      user: { id: user._id, email: user.email, name: user.name },
      token,
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/forgot-password', forgotLimiter, async (req, res) => {
  try {
    const { email } = req.body
    if (!isText(email)) return res.status(400).json({ error: 'Email is required' })
    const user = await User.findOne({ email: email.toLowerCase() })
    if (!user) {
      return res.json({ message: 'If that email exists, a reset link has been sent' })
    }
    const token = crypto.randomBytes(32).toString('hex')
    user.resetToken = token
    user.resetTokenExpiry = Date.now() + 3600000
    await user.save({ validateBeforeSave: false })
    // TODO: email the token to the user. It must never be returned in the response.
    if (process.env.NODE_ENV === 'development') {
      console.log(`Password reset token for ${user.email}: ${token}`)
    }
    res.json({ message: 'If that email exists, a reset link has been sent' })
  } catch (err) {
    res.status(500).json({ error: err.message })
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
      resetToken: token,
      resetTokenExpiry: { $gt: Date.now() },
    })
    if (!user) return res.status(400).json({ error: 'Invalid or expired reset token' })
    user.password = newPassword
    user.resetToken = null
    user.resetTokenExpiry = null
    await user.save()
    res.json({ message: 'Password reset successful' })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
