import 'dotenv/config'
import app from './app.js'
import { connectDB } from './config/db.js'

try {
  await connectDB()
} catch {
  process.exit(1)
}

const PORT = process.env.PORT || 3001
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`))
