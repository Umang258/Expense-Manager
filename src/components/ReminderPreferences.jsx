import { useState } from 'react'
import { isNative } from '../services/platform'
import { canNotify } from '../services/notify'
import { readJson, writeJson } from '../utils/preferences'
import { REMINDER_TYPES } from '../utils/reminders'

function Check({ label, ...props }) {
  return (
    <label className="flex items-center gap-3 py-1.5 text-app">
      <input type="checkbox" className="w-5 h-5 shrink-0" style={{ accentColor: 'hsl(var(--color-primary))' }} {...props} />
      {label}
    </label>
  )
}

export default function ReminderPreferences({ local }) {
  const [settings, setSettings] = useState(() => ({ off: [], notifications: false, details: false, ...readJson('reminders', {}) }))
  const [message, setMessage] = useState('')
  const save = (change) => {
    const next = { ...settings, ...change }
    writeJson('reminders', next)
    setSettings(next)
    if (isNative) import('../native/reminders').then((r) => r.planReminders())
  }
  const toggleNotifications = async (e) => {
    const on = e.target.checked
    const allowed = !on || (isNative ? await (await import('../native/reminders')).allowReminders() : (await Notification.requestPermission()) === 'granted')
    if (!allowed) return setMessage(`Notifications are blocked. Allow them for this ${isNative ? "app in your phone's settings" : 'site in your browser'}, then try again.`)
    setMessage('')
    save({ notifications: on })
  }
  const types = Object.entries(REMINDER_TYPES).filter(([type]) => local || !['card', 'lending', 'invoice', 'goal', 'backup'].includes(type))

  return (
    <section className="bg-app-elevated rounded-2xl border border-app shadow-app overflow-hidden">
      <div className="px-6 py-4 border-b border-app-light">
        <h2 className="text-base font-semibold text-app">Reminders</h2>
        <p className="text-sm text-app-muted mt-0.5">Shown on the dashboard</p>
      </div>
      <div className="p-6 space-y-4 text-sm">
        <div className="grid sm:grid-cols-2">
          {types.map(([type, label]) => <Check key={type} label={label} checked={!settings.off.includes(type)} onChange={(e) => save({ off: e.target.checked ? settings.off.filter((t) => t !== type) : [...settings.off, type] })} />)}
        </div>
        {(isNative || canNotify()) && (
          <div className="pt-4 border-t border-app-light">
            <Check label={isNative ? 'Also send notifications, between 9 and 10 in the morning' : 'Also show notifications while the app is open'} checked={settings.notifications} onChange={toggleNotifications} />
            {settings.notifications && <Check label="Include names and amounts in notifications" checked={settings.details} onChange={(e) => save({ details: e.target.checked })} />}
            <p className="mt-1 text-app-muted">{isNative ? 'They also arrive while the app is closed, for up to two weeks after you last used it.' : "They arrive while the app is open, also in the background. A website can't send them after it is closed."}</p>
          </div>
        )}
        <p role="status" className={message ? 'text-app' : 'sr-only'}>{message}</p>
      </div>
    </section>
  )
}
