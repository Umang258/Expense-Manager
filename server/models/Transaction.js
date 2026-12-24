import mongoose from 'mongoose'

const transactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, required: true, enum: ['income', 'expense'] },
    amount: { type: Number, required: true, min: 0.01 },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    categoryName: { type: String, required: true },
    note: { type: String, default: '' },
    date: { type: Date, required: true },
    paymentMethod: { type: String, default: '' },
    // Made by the device, so a transaction that is sent twice is saved once
    clientId: { type: String },
    // Set on transactions added by a recurring payment
    recurringKey: { type: String },
  },
  { timestamps: true }
)

transactionSchema.index({ userId: 1, date: -1 })
transactionSchema.index(
  { recurringKey: 1 },
  { unique: true, partialFilterExpression: { recurringKey: { $type: 'string' } } }
)
transactionSchema.index(
  { userId: 1, clientId: 1 },
  { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } }
)

export default mongoose.model('Transaction', transactionSchema)
