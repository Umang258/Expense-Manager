import express from 'express'
import cors from 'cors'
import { connectDB } from './config/db.js'
import { configError } from './config/env.js'
import authRoutes from './routes/auth.js'
import categoriesRoutes from './routes/categories.js'
import transactionsRoutes from './routes/transactions.js'
import seedRoutes from './routes/seed.js'
import budgetsRoutes from './routes/budgets.js'
import recurringRoutes from './routes/recurring.js'
import remindersRoutes from './routes/reminders.js'

const app = express()

// Vercel's proxy sets the client IP, which rate limiting depends on
if (process.env.VERCEL) app.set('trust proxy', 1)

app.use(cors({ origin: ['http://localhost:5173', 'http://127.0.0.1:5173'], credentials: true }))
app.use(express.json())

// Never serve requests with a missing or publicly known secret
app.use('/api', (req, res, next) => {
  if (configError) return res.status(500).json({ error: `Server setup problem: ${configError}` })
  next()
})

// Serverless instances start on demand, so make sure the database is connected first
app.use('/api', async (req, res, next) => {
  try {
    await connectDB()
  } catch {
    return res.status(503).json({ error: 'Database unavailable. Please try again later.' })
  }
  next()
})

app.use('/api/auth', authRoutes)
app.use('/api/categories', categoriesRoutes)
app.use('/api/transactions', transactionsRoutes)
app.use('/api/seed', seedRoutes)
app.use('/api/budgets', budgetsRoutes)
app.use('/api/recurring', recurringRoutes)
app.use('/api/reminders', remindersRoutes)

export default app
