import { Router } from 'express'
import Category from '../models/Category.js'
import { authMiddleware } from '../middleware/auth.js'
import { DEFAULT_CATEGORIES } from '../utils/defaultCategories.js'
import { sendError } from '../utils/log.js'

const router = Router()

router.post('/', authMiddleware, async (req, res) => {
  try {
    const existing = await Category.find({ userId: req.user._id })
    const key = (name, type) => `${type}:${name.toLowerCase()}`
    const existingKeys = new Set(existing.map((c) => key(c.name, c.type)))
    const missing = DEFAULT_CATEGORIES.filter(({ name, type }) => !existingKeys.has(key(name, type)))
    await Category.insertMany(missing.map(({ name, type }) => ({ userId: req.user._id, name, type })))
    res.json({ added: missing.length })
  } catch (err) {
    sendError(req, res, err)
  }
})

export default router
