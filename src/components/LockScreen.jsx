import { useEffect, useRef, useState } from 'react'
import AuthCard from './AuthCard'
import { useAuth } from '../context/AuthContext'
import { useLock } from '../hooks/useLock'
import { MAIN_PROFILE, setProfile } from '../local/db'
import { setUp } from '../local/api'
import { eraseRecords, unlock, unlockWithPasskey } from '../local/lock'
import { isNative } from '../services/platform'
import { restart } from '../services/restart'
import { fieldClass } from '../utils/constants'

export default function LockScreen() {
  const { logout } = useAuth()
  const { passkey, digits } = useLock()
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [forgot, setForgot] = useState(false)
  const [typed, setTyped] = useState('')

  const run = async (action) => {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(err.message)
      setPin('')
      setBusy(false)
    }
  }

  // The Android app asks for the fingerprint without a tap, once each time it is opened
  const asked = useRef(false)
  useEffect(() => {
    if (!isNative || !passkey) return
    const ask = () => {
      if (asked.current || document.visibilityState === 'hidden') return
      asked.current = true
      // The PIN field is still there, so closing the window needs no message
      unlockWithPasskey().catch((err) => err.code !== 'CANCELLED' && setError(err.message))
    }
    const change = () => {
      if (document.visibilityState === 'hidden') asked.current = false
      else ask()
    }
    ask()
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [passkey])

  const erase = () =>
    run(async () => {
      await eraseRecords()
      setProfile(MAIN_PROFILE)
      await setUp()
      restart()
    })

  const linkClass = 'text-sm font-medium text-app-muted hover:text-app hover:underline'
  return (
    <AuthCard title="Expense Manager is locked" subtitle={`Enter your ${digits ? 'PIN' : 'password'} to open your records`}>
      <form onSubmit={(e) => { e.preventDefault(); run(() => unlock(pin)) }} className="space-y-4">
        <input
          type="password"
          inputMode={digits ? 'numeric' : 'text'}
          autoComplete="current-password"
          autoFocus
          required
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          aria-label={digits ? 'PIN' : 'Password'}
          className={`${fieldClass} text-center text-lg tracking-widest`}
        />
        {error && <p role="alert" className="text-sm text-app-expense">{error}</p>}
        <button type="submit" disabled={busy} className="w-full py-3 rounded-xl font-semibold text-white bg-app-primary disabled:opacity-50">{busy ? 'Checking...' : 'Unlock'}</button>
        {passkey && (
          <button type="button" disabled={busy} onClick={() => run(unlockWithPasskey)} className="w-full py-3 rounded-xl font-semibold border border-app text-app hover:bg-app-muted disabled:opacity-50">
            Use fingerprint or face
          </button>
        )}
      </form>

      <div className="mt-6 flex justify-between gap-4">
        <button type="button" onClick={() => setForgot((f) => !f)} aria-expanded={forgot} className={linkClass}>Forgot it?</button>
        <button type="button" onClick={logout} className={linkClass}>Use an online account</button>
      </div>
      {forgot && (
        <form onSubmit={(e) => { e.preventDefault(); erase() }} className="mt-4 pt-4 border-t border-app-light space-y-3 text-sm text-app">
          <p>Nobody can open your records without it, including us. You can erase them and start again, then restore a backup file in Settings.</p>
          <label className="block">
            <span className="block mb-2">Type ERASE to delete all records on this device</span>
            <input type="text" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} className={fieldClass} />
          </label>
          <button type="submit" disabled={busy || typed !== 'ERASE'} className="w-full py-2.5 rounded-xl font-medium text-white disabled:opacity-50" style={{ backgroundColor: 'hsl(var(--color-expense))' }}>Erase everything</button>
        </form>
      )}
    </AuthCard>
  )
}
