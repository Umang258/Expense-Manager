import mongoose from 'mongoose'

const categorySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    type: { type: String, required: true, enum: ['income', 'expense'] },
  },
  { timestamps: true }
)

categorySchema.index({ userId: 1, type: 1, name: 1 })

export default mongoose.model('Category', categorySchema)
