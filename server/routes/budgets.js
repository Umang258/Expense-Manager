import { Router } from 'express'
import mongoose from 'mongoose'
import Budget from '../models/Budget.js'
import Transaction from '../models/Transaction.js'
import { authMiddleware } from '../middleware/auth.js'

const router = Router()

router.use(authMiddleware)

// A budget without a category limits all spending together
const OVERALL_NAME = 'Total spending'

function readMonth({ year, month }) {
  const y = parseInt(year, 10)
  const m = parseInt(month, 10)
  const now = new Date()
  const valid = y >= 2000 && y <= 9999 && m >= 1 && m <= 12
  return valid ? { year: y, month: m } : { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 }
}

// A budget applies from the month it was set until a later one replaces it, so
// this takes the newest one up to the given month for each category
async function budgetsWithSpending(userId, { year, month }) {
  const saved = await Budget.find({ userId, $or: [{ year: { $lt: year } }, { year, month: { $lte: month } }] })
    .sort({ year: -1, month: -1 })
    .lean()
  const current = new Map()
  for (const b of saved) {
    const key = String(b.categoryId)
    if (!current.has(key)) current.set(key, b)
  }
  if (current.size === 0) return []

  // Transaction dates are stored as midnight UTC
  const start = new Date(Date.UTC(year, month - 1, 1))
  const end = new Date(Date.UTC(year, month, 1))
  const expenses = await Transaction.aggregate([
    { $match: { userId, type: 'expense', date: { $gte: start, $lt: end } } },
    { $group: { _id: '$categoryId', spent: { $sum: '$amount' } } },
  ])
  const spentByCategory = new Map(expenses.map((e) => [String(e._id), e.spent]))
  const total = expenses.reduce((sum, e) => sum + e.spent, 0)

  return [...current.values()]
    .map((b) => ({ ...b, spent: b.categoryId ? spentByCategory.get(String(b.categoryId)) || 0 : total }))
    .sort((a, b) => Boolean(a.categoryId) - Boolean(b.categoryId) || a.categoryName.localeCompare(b.categoryName))
}

// Get the budgets that apply to a month, with that month's spending
router.get('/', async (req, res) => {
  try {
    const budgets = await budgetsWithSpending(req.user._id, readMonth(req.query))
    res.json(
      budgets.map((b) => ({
        id: String(b._id),
        categoryId: b.categoryId ? String(b.categoryId) : null,
        categoryName: b.categoryName,
        amount: b.amount,
        spent: b.spent,
        remaining: Math.max(0, b.amount - b.spent),
        percentUsed: Math.min(100, (b.spent / b.amount) * 100),
      }))
    )
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Create or update a budget. A categoryId of null sets the overall budget.
router.post('/', async (req, res) => {
  try {
    const { categoryId } = req.body
    const overall = categoryId === null
    const categoryName = overall ? OVERALL_NAME : req.body.categoryName
    const amount = Number(req.body.amount)
    const validCategory =
      overall ||
      (typeof categoryId === 'string' && mongoose.isValidObjectId(categoryId) && typeof categoryName === 'string' && categoryName)

    if (!validCategory || !Number.isFinite(amount) || amount < 0.01) {
      return res.status(400).json({ error: 'A category and a positive amount are required' })
    }

    const { year, month } = readMonth(req.body)
    const budget = await Budget.findOneAndUpdate(
      { userId: req.user._id, categoryId, year, month },
      { categoryName, amount },
      { returnDocument: 'after', upsert: true }
    )

    res.json({
      id: String(budget._id),
      categoryId: budget.categoryId ? String(budget.categoryId) : null,
      categoryName: budget.categoryName,
      amount: budget.amount,
      year: budget.year,
      month: budget.month,
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Delete a budget, including its earlier amounts, which would otherwise apply again
router.delete('/:id', async (req, res) => {
  try {
    const budget = mongoose.isValidObjectId(req.params.id)
      ? await Budget.findOne({ _id: req.params.id, userId: req.user._id })
      : null
    if (!budget) return res.status(404).json({ error: 'Budget not found' })
    await Budget.deleteMany({ userId: req.user._id, categoryId: budget.categoryId })
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Get the budgets that are exceeded or close to their limit
router.get('/alerts', async (req, res) => {
  try {
    const budgets = await budgetsWithSpending(req.user._id, readMonth(req.query))
    const alerts = budgets.map((b) => {
      const percentUsed = (b.spent / b.amount) * 100
      const type = percentUsed >= 100 ? 'exceeded' : 'warning'
      return { type, categoryName: b.categoryName, budget: b.amount, spent: b.spent, percentUsed }
    })
    res.json(alerts.filter((a) => a.percentUsed >= 80))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
