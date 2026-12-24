import mongoose from 'mongoose'
import { FREQUENCIES } from '../utils/recurrence.js'

const recurringSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, required: true, enum: ['income', 'expense'] },
    amount: { type: Number, required: true, min: 0.01 },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    categoryName: { type: String, required: true },
    note: { type: String, default: '' },
    paymentMethod: { type: String, default: '' },
    frequency: { type: String, required: true, enum: FREQUENCIES },
    startDay: { type: String, required: true },
    endDay: { type: String, default: '' },
    // How many payments have been added as transactions so far
    added: { type: Number, default: 0 },
  },
  { timestamps: true }
)

export default mongoose.model('Recurring', recurringSchema)
