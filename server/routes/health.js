import { Router } from 'express'
import mongoose from 'mongoose'
import { sendError } from '../utils/log.js'

const router = Router()

// Used by .github/workflows/monitor.yml. "databaseMs" shows how far away the database is.
router.get('/', async (req, res) => {
  try {
    const start = performance.now()
    await mongoose.connection.db.command({ ping: 1 })
    res.json({ ok: true, databaseMs: Math.round(performance.now() - start) })
  } catch (err) {
    sendError(req, res, err)
  }
})

export default router
