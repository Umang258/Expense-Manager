import { useState } from 'react'
import { format } from 'date-fns'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { createBackup, openBackup, replaceAll } from '../local/backup'
import { useLock } from '../hooks/useLock'
import { restart } from '../services/restart'
import { useOutbox } from '../services/outbox'
import { copyToDevice, hasLocalRecords } from '../services/moveToDevice'
import { formatDate } from '../utils/helpers'
import { downloadFile } from '../utils/transactions'

const LAST_BACKUP = 'lastBackup'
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

function DeviceData({ run, busy, setMessage }) {
  const { enabled: encrypted } = useLock()
  const [password, setPassword] = useState('')
  const [file, setFile] = useState(null) // { contents, name } while it needs a password
  const [filePassword, setFilePassword] = useState('')
  const [lastBackup, setLastBackup] = useState(() => localStorage.getItem(LAST_BACKUP))

  const save = () =>
    run(async () => {
      const today = format(new Date(), 'yyyy-MM-dd')
      downloadFile(await createBackup(password), `expense-manager-backup-${today}.json`, 'application/json')
      localStorage.setItem(LAST_BACKUP, today)
      setLastBackup(today)
      setPassword('')
      setMessage('Check that the backup file was saved, and keep a copy somewhere other than this device.')
    })

  const restore = (contents, secret) =>
    run(async () => {
      const backup = await openBackup(contents, secret)
      if (backup.locked) return setFile({ contents })
      const count = backup.data.transactions.length
      const question = `Replace everything on this device with this backup from ${formatDate(backup.createdAt)}? It has ${count} ${count === 1 ? 'entry' : 'entries'} in ${backup.data.accounts.length} account(s).`
      if (!window.confirm(question)) return setFile(null)
      await replaceAll(backup.data)
      restart()
    })

  const choose = async (e) => {
    const chosen = e.target.files[0]
    e.target.value = '' // so the same file can be chosen again
    setFile(null)
    setFilePassword('')
    if (chosen) restore(await chosen.text(), '')
  }

  return (
    <div className="space-y-6 text-sm text-app">
      <div className="space-y-2">
        <p>Your records are stored only in this browser, on this device. They aren't sent to our server, and we can't recover them for you.</p>
        <p className="text-app-muted">{encrypted ? "They're encrypted with your PIN or password." : "They aren't encrypted on the device, so anyone who can use this browser can see them. Turn on the lock below to encrypt them."} Clearing the browser's data for this site deletes them. Back up often.</p>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); save() }} className="space-y-3">
        <h3 className="font-medium">Back up <span className="font-normal text-app-muted">· {lastBackup ? `Last backup ${formatDate(lastBackup)}` : 'No backup yet'}</span></h3>
        <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} aria-label="Backup password" placeholder="Password to encrypt the file (optional)" />
        <p className="text-app-muted">{password ? "If you forget this password, the backup can't be opened." : 'Without a password, anyone with the file can read it.'}</p>
        <button type="submit" disabled={busy} className={primaryClass}>Save backup file</button>
      </form>
      <div className="space-y-3">
        <h3 className="font-medium">Restore</h3>
        <label className={`inline-block cursor-pointer ${secondaryClass}`}>
          Choose backup file
          <input type="file" accept=".json,application/json" onChange={choose} disabled={busy} className="sr-only" />
        </label>
        {file && (
          <form onSubmit={(e) => { e.preventDefault(); restore(file.contents, filePassword) }} className="flex gap-2">
            <input type="password" autoComplete="off" required value={filePassword} onChange={(e) => setFilePassword(e.target.value)} className={inputClass} aria-label="Password of the backup file" placeholder="Password of this file" />
            <button type="submit" disabled={busy} className={secondaryClass}>Open</button>
          </form>
        )}
      </div>
      <div className="space-y-3">
        <h3 className="font-medium">Import</h3>
        <Link to="/import" className={`inline-block ${secondaryClass}`}>Import a CSV file</Link>
      </div>
    </div>
  )
}

export default function DataSettings() {
  const { user } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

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

  const Content = user?.local ? DeviceData : OnlineData
  return (
    <section className="bg-app-elevated rounded-2xl border border-app shadow-app overflow-hidden">
      <div className="px-6 py-4 border-b border-app-light">
        <h2 className="text-base font-semibold text-app">Data & Backup</h2>
        <p className="text-sm text-app-muted mt-0.5">Where your records are kept</p>
      </div>
      <div className="p-6">
        <Content run={run} busy={busy} setMessage={setMessage} />
        <p role="status" className={message ? 'mt-4 text-sm text-app' : 'sr-only'}>{message}</p>
        {error && <p role="alert" className="mt-4 text-sm text-app-expense">{error}</p>}
      </div>
    </section>
  )
}
