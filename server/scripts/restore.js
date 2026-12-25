// Puts a backup into an empty database. Without --apply it only shows what is in the file.
//   npm run restore -- <file> [--apply]
import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import mongoose from 'mongoose'
import { count, openBackup, restoreBackup } from '../utils/backup.js'

const [file, apply] = process.argv.slice(2)
const { BACKUP_PASSWORD: password, RESTORE_MONGODB_URI: uri } = process.env

if (!file || !password || (apply && (apply !== '--apply' || !uri))) {
  console.error('Usage: npm run restore -- <file> [--apply]\nSet BACKUP_PASSWORD, and for --apply also RESTORE_MONGODB_URI, in server/.env.')
  process.exit(1)
}

try {
  const backup = await openBackup(await readFile(file), password)
  console.log(`Backup from ${backup.createdAt.toISOString()}`, count(backup))
  if (apply) {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000, autoIndex: false, autoCreate: false })
    await restoreBackup(mongoose.connection.db, backup)
    console.log('Restored.')
  } else {
    console.log('Preview only. Run again with --apply to restore it into the database in RESTORE_MONGODB_URI.')
  }
} catch (err) {
  console.error('Restore failed:', err.message)
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}
