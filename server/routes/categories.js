import { Router } from 'express'
import mongoose from 'mongoose'
import Budget from '../models/Budget.js'
import Category from '../models/Category.js'
import Recurring from '../models/Recurring.js'
import Transaction from '../models/Transaction.js'
import { authMiddleware } from '../middleware/auth.js'

const router = Router()

router.use(authMiddleware)

const toJson = (c) => ({ id: String(c._id), name: c.name, type: c.type })
const cleanName = (v) => (typeof v === 'string' ? v.trim() : '')

// Ignores upper and lower case, so "Food" and "food" count as the same name
const nameTaken = (userId, type, name, exceptId) =>
  Category.exists({ userId, type, name, ...(exceptId && { _id: { $ne: exceptId } }) }).collation({
    locale: 'en',
    strength: 2,
  })

async function findOwn(req) {
  if (!mongoose.isValidObjectId(req.params.id)) return null
  return Category.findOne({ _id: req.params.id, userId: req.user._id })
}

router.get('/', async (req, res) => {
  try {
    const { type } = req.query
    const filter = { userId: req.user._id }
    if (type) filter.type = type
    const categories = await Category.find(filter).sort({ name: 1 })
    res.json(categories.map(toJson))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/', async (req, res) => {
  try {
    const name = cleanName(req.body.name)
    const { type } = req.body
    if (!name || !['income', 'expense'].includes(type)) {
      return res.status(400).json({ error: 'Name and type are required' })
    }
    if (await nameTaken(req.user._id, type, name)) {
      return res.status(409).json({ error: `You already have a category called "${name}"` })
    }
    const category = await Category.create({ userId: req.user._id, name, type })
    res.status(201).json(toJson(category))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.put('/:id', async (req, res) => {
  try {
    const name = cleanName(req.body.name)
    if (!name) return res.status(400).json({ error: 'Name is required' })
    const category = await findOwn(req)
    if (!category) return res.status(404).json({ error: 'Category not found' })
    if (await nameTaken(req.user._id, category.type, name, category._id)) {
      return res.status(409).json({ error: `You already have a category called "${name}"` })
    }
    category.name = name
    await category.save()
    // Transactions, budgets and recurring payments keep their own copy of the name
    const change = [{ userId: req.user._id, categoryId: category._id }, { categoryName: name }]
    await Promise.all([Transaction, Budget, Recurring].map((Model) => Model.updateMany(...change)))
    res.json(toJson(category))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Transactions are kept, and still show the category name they were saved with
router.delete('/:id', async (req, res) => {
  try {
    const category = await findOwn(req)
    if (!category) return res.status(404).json({ error: 'Category not found' })
    await Budget.deleteMany({ userId: req.user._id, categoryId: category._id })
    await category.deleteOne()
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
