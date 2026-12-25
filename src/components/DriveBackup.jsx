import { useCallback, useEffect, useState } from 'react'
import { format } from 'date-fns'
import PremiumNote from './PremiumNote'
import { createBackup, fingerprint, makeBackupKey } from '../local/backup'
import { readDevice, removeDevice, writeDevice } from '../local/db'
import { deleteBackup, downloadBackup, KEEP, listBackups, loadGoogle, signIn, signOut, uploadBackup } from '../services/drive'
import { fieldClass } from '../utils/constants'
import { canAdd } from '../utils/plan'

const MIN_LENGTH = 8
const primaryClass = 'px-4 py-2.5 rounded-xl text-white font-medium disabled:opacity-50 bg-app-primary'
const buttonClass = 'px-4 py-2.5 rounded-xl font-medium border border-app text-app hover:bg-app-muted transition-colors disabled:opacity-50'
const when = (time) => format(new Date(time), 'd MMM yyyy, HH:mm')

// onRestore gets the contents of a backup file
export default function DriveBackup({ onRestore, onBackup }) {
  const [settings, setSettings] = useState(undefined) // undefined while loading, null if not set up
  const [form, setForm] = useState(null) // { password, again } while choosing a password
  const [files, setFiles] = useState(null)
  const [status, setStatus] = useState({ text: '' })
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => readDevice('drive').then((s) => {
    setSettings(s ?? null)
    if (s) loadGoogle().catch(() => {}) // tried again when a button is pressed
  }), [])
  useEffect(() => {
    load().catch((err) => setStatus({ text: err.message, bad: true }))
  }, [load])

  const run = async (action) => {
    setBusy(true)
    setStatus({ text: '' })
    try {
      await action()
    } catch (err) {
      setStatus({ text: err.message, bad: true })
    } finally {
      setBusy(false)
    }
  }

  const backUp = async (current) => {
    setStatus({ text: 'Connecting to Google...' })
    await signIn()
    const mark = await fingerprint()
    if (mark === current.mark && !window.confirm('Nothing has changed since your last backup to Google Drive. Save another one?')) return setStatus({ text: '' })
    setStatus({ text: 'Encrypting...' })
    const contents = await createBackup(current)
    await uploadBackup(contents, (p) => setStatus({ text: `Uploading... ${Math.round(p * 100)}%` }))
    const saved = { ...current, mark, lastBackup: Date.now() }
    await writeDevice(saved)
    setSettings(saved)
    setFiles(null)
    onBackup(format(new Date(), 'yyyy-MM-dd'))
    setStatus({ text: 'Backed up to Google Drive, and checked.' })
  }

  const setUp = (e) => {
    e.preventDefault()
    run(async () => {
      if (form.password.length < MIN_LENGTH) throw new Error(`Use at least ${MIN_LENGTH} characters`)
      if (form.password !== form.again) throw new Error('The two passwords are different')
      await signIn()
      const next = { id: 'drive', lastBackup: settings?.lastBackup, ...(await makeBackupKey(form.password)) }
      await writeDevice(next)
      setSettings(next)
      setForm(null)
      await backUp(next)
    })
  }

  const show = () => run(async () => {
    await signIn()
    setFiles(await listBackups())
  })

  const remove = (file) =>
    window.confirm(`Delete the backup from ${when(file.createdTime)} for good?`) && run(async () => {
      await signIn()
      await deleteBackup(file.id)
      setFiles(await listBackups())
    })

  const restore = (file) => run(async () => {
    await signIn()
    setStatus({ text: 'Downloading...' })
    const contents = await downloadBackup(file)
    setStatus({ text: '' })
    await onRestore(contents)
  })

  const disconnect = () =>
    window.confirm('Disconnect Google Drive? Backups that are already there stay there.') && run(async () => {
      await signOut()
      await removeDevice('drive')
      setFiles(null)
      setSettings(null)
      setStatus({ text: 'Disconnected.' })
    })

  if (settings === undefined) return null
  return (
    <section className="bg-app-elevated rounded-2xl border border-app shadow-app overflow-hidden">
      <div className="px-6 py-4 border-b border-app-light">
        <h2 className="text-base font-semibold text-app">Google Drive</h2>
        <p className="text-sm text-app-muted mt-0.5">Optional. An encrypted copy in your own Drive.</p>
      </div>
      <div className="p-6 space-y-4 text-sm text-app">
        {settings ? (
          <>
            <p>{settings.lastBackup ? `Last backup: ${when(settings.lastBackup)}` : 'No backup yet'}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => run(() => backUp(settings))} className={primaryClass}>Back up to Drive now</button>
              <button type="button" disabled={busy} onClick={show} className={buttonClass}>Show backups</button>
              <button type="button" disabled={busy} onClick={() => setForm({ password: '', again: '' })} className={buttonClass}>Change password</button>
              <button type="button" disabled={busy} onClick={disconnect} className={buttonClass}>Disconnect</button>
            </div>
            <p className="text-app-muted">The newest {KEEP} backups are kept. Google asks for your permission again about once an hour, so a backup always needs your tap.</p>
          </>
        ) : (
          <>
            <p>The app can only see its own backups, not your other files. Backups are encrypted with a password before they leave this device, so Google can't read them.</p>
            {!form && (canAdd('googleDrive') ? <button type="button" onClick={() => { setForm({ password: '', again: '' }); loadGoogle().catch((err) => setStatus({ text: err.message, bad: true })) }} className={primaryClass}>Set up Google Drive</button> : <PremiumNote />)}
          </>
        )}
        {form && (
          <form onSubmit={setUp} className="space-y-3">
            <input type="password" autoComplete="new-password" required aria-label="Password for Drive backups" placeholder="Password for Drive backups" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} className={fieldClass} />
            <input type="password" autoComplete="new-password" required aria-label="Repeat the password" placeholder="Repeat the password" value={form.again} onChange={(e) => setForm((f) => ({ ...f, again: e.target.value }))} className={fieldClass} />
            <p className="font-medium">Write this password down. You need it to restore on another device, and nobody can recover it. {settings && 'Backups made before now keep their old password.'}</p>
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className={primaryClass}>{settings ? 'Save and back up' : 'Connect and back up'}</button>
              <button type="button" onClick={() => setForm(null)} className={buttonClass}>Cancel</button>
            </div>
          </form>
        )}
        {files && (
          <ul className="space-y-2">
            {files.length === 0 && <li className="text-app-muted">There are no backups in Drive.</li>}
            {files.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-app-light px-4 py-2">
                <span className="flex-1 min-w-[140px]">{when(f.createdTime)} <span className="text-app-muted">· {Math.max(1, Math.round(f.size / 1024)).toLocaleString()} KB</span></span>
                <button type="button" disabled={busy} onClick={() => restore(f)} className={buttonClass}>Restore</button>
                <button type="button" disabled={busy} onClick={() => remove(f)} className={buttonClass}>Delete</button>
              </li>
            ))}
          </ul>
        )}
        <p role="status" className={status.text ? (status.bad ? 'text-app-expense' : '') : 'sr-only'}>{status.text}</p>
      </div>
    </section>
  )
}
