import { runAutoBackup } from '../local/autoBackup'
import { writeToFolder } from './device'

let running = Promise.resolve()

// One at a time. force also makes a backup if none is due or nothing has changed.
export function backUp(options) {
  const next = running.then(async () => {
    const saved = await runAutoBackup(writeToFolder, options)
    if (saved) localStorage.setItem('lastBackup', saved.lastDay) // so there is no reminder
    return saved
  })
  running = next.catch(() => {})
  return next
}

// The problem is also kept, and shown in Settings. Until a backup works, the reminder to make
// one still comes.
export const backUpIfDue = () => backUp().catch((err) => console.error('Automatic backup failed:', err.message))
