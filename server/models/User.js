import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    resetToken: { type: String, default: null },
    passwordChangedAt: { type: Date, default: null },
    resetTokenExpiry: { type: Date, default: null },
    reminder: {
      enabled: { type: Boolean, default: false },
      timeZone: { type: String },
      lastSentOn: { type: String }, // the user's local date, such as 2026-01-31
    },
  },
  { timestamps: true }
)

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return
  this.password = await bcrypt.hash(this.password, 10)
})

userSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password)
}

export default mongoose.model('User', userSchema)
