import { lazy, Suspense, useState } from 'react'
import { format } from 'date-fns'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { createBackup, mergeAll, openBackup, replaceAll } from '../local/backup'
import Dropdown from './Dropdown'
import DriveBackup from './DriveBackup'
import PremiumNote from './PremiumNote'
import { driveAvailable } from '../services/drive'
import { canAdd } from '../utils/plan'
import { BACKUP_SCHEDULES, getBackupSchedule } from '../utils/preferences'
import { useLock } from '../hooks/useLock'
import { recheckRecurring, restart } from '../services/restart'
import { useOutbox } from '../services/outbox'
import { copyToDevice, hasLocalRecords } from '../services/moveToDevice'
import { formatDate } from '../utils/helpers'
import { saveFile } from '../services/files'
import { isNative } from '../services/platform'

const LAST_BACKUP = 'lastBackup'
const BackupSettings = isNative ? lazy(() => import('../native/BackupSettings')) : null
const inputClass =
  'w-full px-4 py-2.5 rounded-xl border border-app bg-app-elevated text-app placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.25)] focus:border-[hsl(var(--color-primary))]'
const primaryClass = 'px-4 py-2.5 rounded-xl text-white font-medium disabled:opacity-50 bg-app-primary'
const secondaryClass = 'px-4 py-2.5 rounded-xl font-medium border border-app text-app hover:bg-app-muted transition-colors disabled:opacity-50'

function OnlineData({ run, busy }) {
  const { startOnDevice } = useAuth()
  const waiting = useOutbox()

  const move = () =>
    run(async () => {
      if (waiting.length > 0) throw new Error("Some transactions haven't been sent yet. Go online and wait until they are sent.")
      if (await hasLocalRecords()) {
        if (!window.confirm('This device already has records of its own. Replace them with a copy of your online account?')) return
      } else if (!window.confirm('Copy your records to this device and use the app without your account?')) return
      await copyToDevice()
      await startOnDevice()
      restart()
    })

  return (
    <div className="space-y-3 text-sm text-app">
      <p>Your records are stored in your online account. You can copy them to this device and use the app without an account. That adds separate accounts, transfers and backup files.</p>
      <p className="text-app-muted">Your online records stay as they are. After copying, changes on this device don't reach your online account or your other devices. Email reminders stop only if you turn them off first.</p>
      <button type="button" onClick={move} disabled={busy} className={primaryClass}>Copy to this device</button>
    </div>
  )
}

function DeviceData({ run, busy, setMessage, lastBackup, setLastBackup, backup, setBackup, restore }) {
  const { enabled: encrypted } = useLock()
  const [password, setPassword] = useState('')
  const [filePassword, setFilePassword] = useState('')
  const [schedule, setSchedule] = useState(getBackupSchedule)

  const save = () =>
    run(async () => {
      const today = format(new Date(), 'yyyy-MM-dd')
      if (!(await saveFile(await createBackup(password), `expense-manager-backup-${today}.json`, 'application/json'))) return
      setLastBackup(today)
      setPassword('')
      setMessage(isNative ? 'Backup saved. Keep a copy somewhere other than this device.' : 'Check that the backup file was saved, and keep a copy somewhere other than this device.')
    })

  const choose = async (e) => {
    const chosen = e.target.files[0]
    e.target.value = '' // so the same file can be chosen again
    setBackup(null)
    setFilePassword('')
    if (chosen) run(async () => restore(await chosen.text()))
  }

  const merge = () =>
    run(async () => {
      const added = await mergeAll(backup.data)
      recheckRecurring()
      setBackup(null)
      setMessage(`Added ${added} ${added === 1 ? 'entry' : 'entries'}. What was already on this device was kept.`)
    })

  const replace = () => {
    if (!window.confirm('Delete everything on this device and use this backup instead?')) return
    run(async () => {
      await replaceAll(backup.data)
      restart()
    })
  }

  const count = backup?.data?.transactions.length
  return (
    <div className="space-y-6 text-sm text-app">
      <div className="space-y-2">
        <p>{isNative ? 'Your records are stored in this app, on this device. The app has no permission to use the internet, so it can’t send them anywhere.' : "Your records are stored in this browser, on this device. They aren't sent to our server, and we can't recover them for you."}</p>
        <p className="text-app-muted">{encrypted ? "They're encrypted with your PIN or password." : `They aren't encrypted on the device, so anyone who can use this ${isNative ? 'phone' : 'browser'} can see them. Turn on the lock below to encrypt them.`} {isNative ? 'Uninstalling the app' : "Clearing the browser's data for this site"} deletes them. Back up often.</p>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); save() }} className="space-y-3">
        <h3 className="font-medium">Back up <span className="font-normal text-app-muted">· {lastBackup ? `Last backup ${formatDate(lastBackup)}` : 'No backup yet'}</span></h3>
        <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} aria-label="Backup password" placeholder="Password to encrypt the file (optional)" />
        <p className="text-app-muted">{password ? "If you forget this password, the backup can't be opened." : 'Without a password, anyone with the file can read it.'} It has every profile, your receipts and your settings.</p>
        <button type="submit" disabled={busy} className={primaryClass}>Save backup file</button>
      </form>
      <div className="flex flex-wrap items-center gap-3">
        <span>Remind me to back up</span>
        <Dropdown value={schedule} onChange={(v) => { if (v) { localStorage.setItem('backupEvery', v); setSchedule(v) } }} options={Object.entries(BACKUP_SCHEDULES).map(([value, label]) => ({ value, label }))} className="w-44" />
      </div>
      <div className="space-y-3">
        <h3 className="font-medium">Restore</h3>
        <p className="text-app-muted">You can use a backup from another phone or computer, iPhone or Android.</p>
        <label className={`inline-block cursor-pointer ${secondaryClass}`}>
          Choose backup file
          <input type="file" accept=".json,application/json" onChange={choose} disabled={busy} className="sr-only" />
        </label>
        {backup?.locked && (
          <form onSubmit={(e) => { e.preventDefault(); run(() => restore(backup.contents, filePassword)) }} className="flex gap-2">
            <input autoFocus type="password" autoComplete="off" required value={filePassword} onChange={(e) => setFilePassword(e.target.value)} className={inputClass} aria-label="Password of the backup file" placeholder="Password of this backup" />
            <button type="submit" disabled={busy} className={secondaryClass}>Open</button>
          </form>
        )}
        {backup?.data && (
          <div className="rounded-xl border border-app p-4 space-y-3">
            <p className="font-medium">Backup from {formatDate(backup.createdAt)} · {count} {count === 1 ? 'entry' : 'entries'} in {backup.data.accounts.length} account(s)</p>
            <p><b>Add to this device:</b> keeps everything here and adds what is missing. Entries you deleted since the backup come back.</p>
            <p><b>Replace everything:</b> deletes what is on this device first.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={merge} className={primaryClass}>Add to this device</button>
              <button type="button" disabled={busy} onClick={replace} className={secondaryClass}>Replace everything</button>
              <button type="button" disabled={busy} onClick={() => setBackup(null)} className={secondaryClass}>Cancel</button>
            </div>
          </div>
        )}
      </div>
      <div className="space-y-3">
        <h3 className="font-medium">Import</h3>
        {canAdd('csvImport') ? <Link to="/import" className={`inline-block ${secondaryClass}`}>Import a CSV file</Link> : <PremiumNote />}
      </div>
    </div>
  )
}

export default function DataSettings() {
  const { user } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [lastBackup, setLast] = useState(() => localStorage.getItem(LAST_BACKUP))
  const [backup, setBackup] = useState(null) // { locked, contents } or { data, createdAt }
  const setLastBackup = (day) => {
    localStorage.setItem(LAST_BACKUP, day)
    setLast(day)
  }
  // Opens a backup, and then asks what to do with it
  const restore = async (contents, password) => setBackup({ ...(await openBackup(contents, password)), contents })

  const run = async (action) => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await action()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
    <section className="bg-app-elevated rounded-2xl border border-app shadow-app overflow-hidden">
      <div className="px-6 py-4 border-b border-app-light">
        <h2 className="text-base font-semibold text-app">Data & Backup</h2>
        <p className="text-sm text-app-muted mt-0.5">Where your records are kept</p>
      </div>
      <div className="p-6">
        {user?.local ? <DeviceData {...{ run, busy, setMessage, lastBackup, setLastBackup, backup, setBackup, restore }} /> : <OnlineData run={run} busy={busy} />}
        <p role="status" className={message ? 'mt-4 text-sm text-app' : 'sr-only'}>{message}</p>
        {error && <p role="alert" className="mt-4 text-sm text-app-expense">{error}</p>}
      </div>
    </section>
    {BackupSettings && <Suspense><BackupSettings onBackup={setLastBackup} /></Suspense>}
    {user?.local && !isNative && driveAvailable && <DriveBackup onRestore={restore} onBackup={setLastBackup} />}
    </>
  )
}
