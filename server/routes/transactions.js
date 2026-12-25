import { Router } from 'express'
import mongoose from 'mongoose'
import Transaction from '../models/Transaction.js'
import { authMiddleware } from '../middleware/auth.js'

const router = Router()

router.use(authMiddleware)

const toJson = (t) => ({
  id: String(t._id),
  userId: String(t.userId),
  categoryId: String(t.categoryId),
  type: t.type,
  amount: t.amount,
  categoryName: t.categoryName,
  note: t.note,
  date: t.date,
  paymentMethod: t.paymentMethod,
  clientId: t.clientId,
  recurring: Boolean(t.recurringKey),
})

router.get('/', async (req, res) => {
  try {
    const { type, categoryId, startDate, endDate, limit } = req.query
    const filter = { userId: req.user._id }
    if (type) filter.type = type
    if (categoryId) filter.categoryId = categoryId
    if (startDate && endDate) {
      filter.date = { $gte: new Date(startDate), $lte: new Date(endDate) }
    } else if (startDate) {
      filter.date = { $gte: new Date(startDate) }
    } else if (endDate) {
      filter.date = { $lte: new Date(endDate) }
    }

    let q = Transaction.find(filter).sort({ date: -1 })
    if (limit) q = q.limit(parseInt(limit, 10))
    const list = await q.lean()
    res.json(list.map(toJson))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/', async (req, res) => {
  try {
    const { type, categoryId, categoryName, note, paymentMethod, clientId } = req.body
    const amount = Number(req.body.amount)
    const date = new Date(req.body.date)
    const valid =
      ['income', 'expense'].includes(type) &&
      Number.isFinite(amount) &&
      amount >= 0.01 &&
      typeof categoryId === 'string' &&
      mongoose.isValidObjectId(categoryId) &&
      typeof categoryName === 'string' &&
      categoryName.trim() &&
      req.body.date &&
      !Number.isNaN(date.getTime()) &&
      (clientId === undefined || (typeof clientId === 'string' && /^[\w-]{16,64}$/.test(clientId)))
    if (!valid) return res.status(400).json({ error: 'Invalid transaction data' })

    const fields = {
      type,
      amount,
      categoryId,
      categoryName: categoryName.trim(),
      note: String(note || '').trim(),
      date,
      paymentMethod: String(paymentMethod || '').trim(),
    }
    const userId = req.user._id
    let t
    if (clientId) {
      // Sent again after a lost reply, this updates the first copy instead of adding another
      const save = () =>
        Transaction.findOneAndUpdate({ userId, clientId }, { $set: fields }, { upsert: true, returnDocument: 'after' })
      t = await save().catch((err) => {
        if (err.code !== 11000) throw err
        return save() // both copies arrived at the same moment
      })
    } else {
      t = await Transaction.create({ userId, ...fields })
    }
    res.status(201).json(toJson(t))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.put('/:id', async (req, res) => {
  try {
    const t = await Transaction.findOne({ _id: req.params.id, userId: req.user._id })
    if (!t) return res.status(404).json({ error: 'Transaction not found' })
    const { amount, categoryId, categoryName, note, date, paymentMethod } = req.body
    if (amount != null) t.amount = Number(amount)
    if (categoryId) t.categoryId = categoryId
    if (categoryName) t.categoryName = categoryName.trim()
    if (note !== undefined) t.note = note.trim()
    if (date) t.date = new Date(date)
    if (paymentMethod !== undefined) t.paymentMethod = paymentMethod.trim()
    await t.save()
    res.json(toJson(t))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.delete('/:id', async (req, res) => {
  try {
    const result = await Transaction.deleteOne({ _id: req.params.id, userId: req.user._id })
    if (result.deletedCount === 0) return res.status(404).json({ error: 'Transaction not found' })
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
