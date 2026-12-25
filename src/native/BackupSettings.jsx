import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import Dropdown from '../components/Dropdown'
import { useLock } from '../hooks/useLock'
import { KEEP, NEEDS_PASSWORD, readAutoBackup, setUpAutoBackup, stopAutoBackup } from '../local/autoBackup'
import { fieldClass } from '../utils/constants'
import { BACKUP_SCHEDULES } from '../utils/preferences'
import { backUp } from './autoBackup'
import { chooseFolder, releaseFolder } from './device'

const primaryClass = 'px-4 py-2.5 rounded-xl text-white font-medium disabled:opacity-50 bg-app-primary'
const buttonClass = 'px-4 py-2.5 rounded-xl font-medium border border-app text-app hover:bg-app-muted transition-colors disabled:opacity-50'
const EVERY = Object.entries(BACKUP_SCHEDULES).filter(([value]) => value !== 'never').map(([value, label]) => ({ value, label }))
const EMPTY = { every: 'daily', password: '', again: '' }

export default function BackupSettings({ onBackup }) {
  const { enabled: lockOn } = useLock()
  const [settings, setSettings] = useState(undefined) // undefined while loading, null if off
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState({ text: '' })

  useEffect(() => {
    readAutoBackup().then(setSettings).catch((err) => setStatus({ text: err.message, bad: true }))
  }, [])

  const run = async (action) => {
    setBusy(true)
    setStatus({ text: '' })
    try {
      await action()
    } catch (err) {
      setStatus({ text: err.message, bad: true })
    } finally {
      setSettings(await readAutoBackup())
      setBusy(false)
    }
  }

  const showSaved = (day) => {
    onBackup(day)
    setStatus({ text: 'Backup saved.' })
  }

  const backUpNow = async () => {
    const saved = await backUp({ force: true })
    if (saved) showSaved(saved.lastDay)
  }

  const setUp = (e) => {
    e.preventDefault()
    run(async () => {
      if (form.password !== form.again) throw new Error('The two passwords are different')
      if (!form.password && lockOn) throw new Error('Choose a password, because the lock is on.')
      const chosen = await chooseFolder()
      if (!chosen) return
      await setUpAutoBackup({ ...chosen, every: form.every, password: form.password })
      if (settings && settings.folder !== chosen.folder) await releaseFolder(settings.folder)
      setForm(null)
      // Coming back from choosing the folder may have started this backup already, so it isn't forced
      await backUp()
      const { lastDay } = (await readAutoBackup()) ?? {}
      if (lastDay) showSaved(lastDay)
    })
  }

  const stop = () =>
    window.confirm('Turn off automatic backups? The files that are already saved stay there.') && run(async () => {
      await stopAutoBackup()
      await releaseFolder(settings.folder)
    })

  if (settings === undefined) return null
  const problem = settings && (lockOn && !settings.key ? NEEDS_PASSWORD : settings.error)
  const field = (name) => ({ type: 'password', autoComplete: 'new-password', required: lockOn, value: form[name], onChange: (e) => setForm((f) => ({ ...f, [name]: e.target.value })), className: fieldClass })
  return (
    <section className="bg-app-elevated rounded-2xl border border-app shadow-app">
      <div className="px-6 py-4 border-b border-app-light">
        <h2 className="text-base font-semibold text-app">Automatic backups</h2>
        <p className="text-sm text-app-muted mt-0.5">Saved in a folder you choose, when you open or leave the app</p>
      </div>
      <div className="p-6 space-y-4 text-sm text-app">
        {settings ? (
          <>
            <p>
              {EVERY.find((e) => e.value === settings.every)?.label}, in <b>{settings.folderName || 'the chosen folder'}</b>{settings.key ? ', encrypted' : ', not encrypted'}.
              {' '}{settings.lastBackup ? `Last backup ${format(settings.lastBackup, 'd MMM yyyy, HH:mm')}.` : 'No backup yet.'}
            </p>
            {problem && !status.bad && <p role="alert" className="text-app-expense">{problem}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => run(backUpNow)} className={primaryClass}>Back up now</button>
              <button type="button" disabled={busy} onClick={() => setForm({ ...EMPTY, every: settings.every })} className={buttonClass}>Change</button>
              <button type="button" disabled={busy} onClick={stop} className={buttonClass}>Turn off automatic backups</button>
            </div>
          </>
        ) : (
          !form && <button type="button" onClick={() => setForm(EMPTY)} className={primaryClass}>Set up automatic backups</button>
        )}
        {form && (
          <form onSubmit={setUp} className="space-y-3">
            <Dropdown value={form.every} onChange={(every) => every && setForm((f) => ({ ...f, every }))} options={EVERY} className="max-w-60" />
            <input {...field('password')} aria-label="Password for automatic backups" placeholder={lockOn ? 'Password for the files' : 'Password for the files (optional)'} />
            {(form.password || lockOn) && <input {...field('again')} aria-label="Repeat the password" placeholder="Repeat the password" />}
            <p className="text-app-muted">{form.password ? 'Write this password down. Nobody can recover it, and the backups can’t be opened without it.' : 'Without a password, any app or person that can open the folder can read the files.'}</p>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={busy} className={primaryClass}>Choose folder</button>
              <button type="button" onClick={() => setForm(null)} className={buttonClass}>Cancel</button>
            </div>
          </form>
        )}
        <p className="text-app-muted">The newest {KEEP} are kept. If the phone is lost, files on it are lost too, so copy one somewhere else from time to time.</p>
        <p role="status" className={status.text ? (status.bad ? 'text-app-expense' : '') : 'sr-only'}>{status.text}</p>
      </div>
    </section>
  )
}
