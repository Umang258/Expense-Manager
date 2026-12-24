import { Router } from 'express'
import mongoose from 'mongoose'
import Category from '../models/Category.js'
import Recurring from '../models/Recurring.js'
import Transaction from '../models/Transaction.js'
import { authMiddleware } from '../middleware/auth.js'
import { addDays, FREQUENCIES, isDay, nextDay, toDay } from '../utils/recurrence.js'

const router = Router()

router.use(authMiddleware)

const toJson = (r) => ({
  id: String(r._id),
  type: r.type,
  amount: r.amount,
  categoryId: String(r.categoryId),
  categoryName: r.categoryName,
  note: r.note,
  paymentMethod: r.paymentMethod,
  frequency: r.frequency,
  startDay: r.startDay,
  endDay: r.endDay,
  nextDay: nextDay(r),
})

const text = (v) => (typeof v === 'string' ? v.trim() : '')
const findOwn = (req) =>
  mongoose.isValidObjectId(req.params.id) ? Recurring.findOne({ _id: req.params.id, userId: req.user._id }) : null

// Checks the fields that can be set both when adding and when editing
async function readDetails(req, type, startDay, current) {
  const { categoryId, endDay } = req.body
  const amount = Number(req.body.amount)
  if (!Number.isFinite(amount) || amount < 0.01) return { error: 'Amount must be positive' }
  if (endDay && (!isDay(endDay) || endDay < startDay)) return { error: 'The last date must be after the first date' }

  let category = null
  if (typeof categoryId === 'string' && mongoose.isValidObjectId(categoryId)) {
    category = await Category.findOne({ _id: categoryId, userId: req.user._id, type })
    // A category that has since been deleted can stay on a payment that already uses it
    if (!category && current && String(current.categoryId) === categoryId) {
      category = { _id: current.categoryId, name: current.categoryName }
    }
  }
  if (!category) return { error: 'Category is required' }

  return {
    details: {
      amount,
      categoryId: category._id,
      categoryName: category.name,
      note: text(req.body.note),
      paymentMethod: text(req.body.paymentMethod),
      endDay: endDay || '',
    },
  }
}

router.get('/', async (req, res) => {
  try {
    const list = (await Recurring.find({ userId: req.user._id })).map(toJson)
    // Soonest first, finished ones last
    const key = (r) => r.nextDay ?? '9999'
    res.json(list.sort((a, b) => key(a).localeCompare(key(b))))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/', async (req, res) => {
  try {
    const { type, frequency, startDay } = req.body
    if (!['income', 'expense'].includes(type) || !FREQUENCIES.includes(frequency) || !isDay(startDay)) {
      return res.status(400).json({ error: 'Type, frequency and first date are required' })
    }
    if (startDay < addDays(toDay(new Date()), -366)) {
      return res.status(400).json({ error: 'The first date can be at most a year ago' })
    }
    const { error, details } = await readDetails(req, type, startDay)
    if (error) return res.status(400).json({ error })
    const recurring = await Recurring.create({ userId: req.user._id, type, frequency, startDay, ...details })
    res.status(201).json(toJson(recurring))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Adds a transaction for every payment due up to today. Safe to call repeatedly.
router.post('/run', async (req, res) => {
  try {
    // "Today" depends on where the user is, so the browser sends it
    const { today } = req.body
    const serverDay = toDay(new Date())
    if (!isDay(today) || today < addDays(serverDay, -1) || today > addDays(serverDay, 1)) {
      return res.status(400).json({ error: "Your device's date looks wrong" })
    }

    let created = 0
    for (const r of await Recurring.find({ userId: req.user._id })) {
      const upserts = []
      let { added } = r
      for (;;) {
        const day = nextDay({ startDay: r.startDay, endDay: r.endDay, frequency: r.frequency, added })
        if (!day || day > today) break
        // The key identifies this payment, so two tabs can't add it twice
        const recurringKey = `${r._id}:${added}`
        upserts.push({
          updateOne: {
            filter: { recurringKey },
            update: {
              $setOnInsert: {
                recurringKey,
                userId: r.userId,
                type: r.type,
                amount: r.amount,
                categoryId: r.categoryId,
                categoryName: r.categoryName,
                note: r.note,
                paymentMethod: r.paymentMethod,
                date: new Date(day),
              },
            },
            upsert: true,
          },
        })
        added++
      }
      if (upserts.length === 0) continue
      try {
        created += (await Transaction.bulkWrite(upserts, { ordered: false })).upsertedCount
      } catch (err) {
        if (err.code !== 11000) throw err // another tab added it at the same moment
      }
      await Recurring.updateOne({ _id: r._id }, { $max: { added } })
    }
    res.json({ created })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Changes apply to future payments. Transactions already added are left alone.
router.put('/:id', async (req, res) => {
  try {
    const recurring = await findOwn(req)
    if (!recurring) return res.status(404).json({ error: 'Recurring payment not found' })
    const { error, details } = await readDetails(req, recurring.type, recurring.startDay, recurring)
    if (error) return res.status(400).json({ error })
    recurring.set(details)
    await recurring.save()
    res.json(toJson(recurring))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.delete('/:id', async (req, res) => {
  try {
    const recurring = await findOwn(req)
    if (!recurring) return res.status(404).json({ error: 'Recurring payment not found' })
    await recurring.deleteOne()
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
