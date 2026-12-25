// Saves an encrypted copy of the whole online database. See "Database backups" in README.md.
//   npm run backup -- <folder>
import 'dotenv/config'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import mongoose from 'mongoose'
import { count, makeBackup, openBackup } from '../utils/backup.js'

const KEEP = 14
const NAME = /^expense-manager-\d{4}-\d{2}-\d{2}T\d{6}\.backup$/
const folder = process.argv[2]
const password = process.env.BACKUP_PASSWORD
const uri = process.env.BACKUP_MONGODB_URI || process.env.MONGODB_URI

if (!folder || !uri || !(password?.length >= 12)) {
  console.error('Usage: npm run backup -- <folder>\nSet BACKUP_MONGODB_URI, and BACKUP_PASSWORD with at least 12 characters, in server/.env.')
  process.exit(1)
}

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000, autoIndex: false, autoCreate: false })
  const file = await makeBackup(mongoose.connection.db, password)
  const name = `expense-manager-${new Date().toISOString().slice(0, 19).replaceAll(':', '')}.backup`
  const target = path.join(folder, name)
  await mkdir(folder, { recursive: true })
  await writeFile(`${target}.part`, file)
  const saved = await openBackup(await readFile(`${target}.part`), password) // proves it can be opened
  await rename(`${target}.part`, target)
  console.log(`Saved ${target}`, count(saved))

  const old = (await readdir(folder)).filter((f) => NAME.test(f)).sort().slice(0, -KEEP)
  for (const f of old) await rm(path.join(folder, f))
} catch (err) {
  console.error('Backup failed:', err.message)
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}
