import { Router } from 'express'
import Category from '../models/Category.js'
import { authMiddleware } from '../middleware/auth.js'
import { DEFAULT_CATEGORIES } from '../utils/defaultCategories.js'

const router = Router()

router.post('/', authMiddleware, async (req, res) => {
  try {
    const existing = await Category.find({ userId: req.user._id })
    const key = (name, type) => `${type}:${name.toLowerCase()}`
    const existingKeys = new Set(existing.map((c) => key(c.name, c.type)))
    let added = 0
    for (const { name, type } of DEFAULT_CATEGORIES) {
      if (existingKeys.has(key(name, type))) continue
      await Category.create({ userId: req.user._id, name, type })
      existingKeys.add(key(name, type))
      added++
    }
    res.json({ added })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
