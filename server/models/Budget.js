import mongoose from 'mongoose'

const budgetSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // null for the overall budget
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
    categoryName: { type: String, required: true },
    amount: { type: Number, required: true, min: 0.01 },
    // The first month this amount applies to
    year: { type: Number, required: true },
    month: { type: Number, required: true },
  },
  { timestamps: true }
)

budgetSchema.index({ userId: 1, categoryId: 1, year: 1, month: 1 }, { unique: true })

export default mongoose.model('Budget', budgetSchema)
