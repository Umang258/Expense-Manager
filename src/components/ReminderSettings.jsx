import { useEffect, useState } from 'react'
import { api } from '../services/api'

// When the server sends reminders. Keep in step with "crons" in vercel.json.
function sendTime() {
  const d = new Date()
  d.setUTCHours(14, 30, 0, 0)
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export default function ReminderSettings({ email }) {
  const [settings, setSettings] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api.reminders.get().then(setSettings).catch((err) => setError(err.message))
  }, [])

  const toggle = async (e) => {
    const enabled = e.target.checked
    setSaving(true)
    setError('')
    try {
      setSettings(await api.reminders.save(enabled, Intl.DateTimeFormat().resolvedOptions().timeZone))
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const unavailable = settings && !settings.available
  return (
    <section className="bg-app-elevated rounded-2xl border border-app shadow-app overflow-hidden">
      <div className="px-6 py-4 border-b border-app-light">
        <h2 className="text-base font-semibold text-app">Daily Reminder</h2>
        <p className="text-sm text-app-muted mt-0.5">An email on days when you haven't added anything</p>
      </div>
      <div className="p-6 space-y-2">
        <label className="flex items-start gap-3 text-app">
          <input
            type="checkbox"
            checked={Boolean(settings?.enabled)}
            disabled={!settings || saving || (unavailable && !settings.enabled)}
            onChange={toggle}
            className="mt-0.5 w-5 h-5 shrink-0"
            style={{ accentColor: 'hsl(var(--color-primary))' }}
          />
          <span className="min-w-0 break-words">Email {email} at around {sendTime()}</span>
        </label>
        {unavailable && <p className="text-sm text-app-muted">Reminders are not set up on the server yet.</p>}
        {error && <p role="alert" className="text-sm text-app-expense">{error}</p>}
      </div>
    </section>
  )
}
