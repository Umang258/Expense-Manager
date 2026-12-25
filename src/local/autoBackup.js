import { format } from 'date-fns'
import { isBackupDue } from '../utils/preferences.js'
import { createBackup, fingerprint, makeBackupKey } from './backup.js'
import { newId, readDevice, removeDevice, writeDevice } from './db.js'
import { getLockState } from './lock.js'

// Backups that the Android app makes by itself. Records only change while the app is used,
// so a backup when the app is opened or left has everything. Nothing has to run in between.

const ID = 'autoBackup'
export const KEEP = 10
export const MIN_LENGTH = 8
export const NEEDS_PASSWORD = 'Automatic backups are paused. The lock is on, so they need a password.'

export const readAutoBackup = async () => (await readDevice(ID)) ?? null
export const stopAutoBackup = () => removeDevice(ID)

// The password isn't stored, only a key made from it that can't be read out
export async function setUpAutoBackup({ folder, folderName, every, password }) {
  if (password && password.length < MIN_LENGTH) throw new Error(`Use at least ${MIN_LENGTH} characters`)
  // A readable copy next to encrypted records would make the lock useless
  if (!password && getLockState().enabled) throw new Error('Choose a password, because the lock is on.')
  await writeDevice({ id: ID, version: newId(), folder, folderName, every, ...(password && (await makeBackupKey(password))) })
}

// Returns the new settings if a backup was written, or null. write() saves the file.
export async function runAutoBackup(write, { force = false, now = new Date() } = {}) {
  const lock = getLockState()
  if (lock.locked) return null
  const settings = await readAutoBackup()
  if (!settings) return null
  const today = format(now, 'yyyy-MM-dd')
  if (!force && !isBackupDue(settings.every, settings.lastDay, today)) return null
  const save = async (changes) => {
    // Turned off or changed while the backup was being made
    const latest = await readAutoBackup()
    if (latest?.version !== settings.version) return null
    const next = { ...latest, ...changes }
    await writeDevice(next)
    return next
  }
  try {
    if (lock.enabled && !settings.key) throw new Error(NEEDS_PASSWORD)
    const mark = await fingerprint()
    if (!force && mark === settings.mark && !settings.error) return null
    const contents = await createBackup(settings.key ? settings : '')
    await write({ folder: settings.folder, name: `expense-manager-auto-${format(now, 'yyyy-MM-dd-HHmmss')}.json`, contents, keep: KEEP })
    return await save({ mark, lastDay: today, lastBackup: now.getTime(), error: '' })
  } catch (err) {
    await save({ error: err.message })
    throw err
  }
}
