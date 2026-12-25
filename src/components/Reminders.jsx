import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { Link } from 'react-router-dom'
import { useList } from '../hooks/useList'
import { isLocal } from '../services/mode'
import { notify } from '../services/notify'
import { getBackupSchedule, readJson, writeJson } from '../utils/preferences'
import { buildReminders } from '../utils/reminders'

const SEEN = 'remindersSeen'

export default function Reminders(data) {
  const [invoices] = useList('invoices')
  const [dismissed, setDismissed] = useState(() => readJson(SEEN, []))
  const [now, setNow] = useState(() => new Date())

  // The app can stay open for days
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15 * 60000)
    return () => clearInterval(timer)
  }, [])

  const { off = [], notifications, details } = readJson('reminders', {})
  const items = buildReminders({ ...data, invoices, now, off, backup: isLocal() ? { schedule: getBackupSchedule(), last: localStorage.getItem('lastBackup') } : undefined })
    .filter((i) => !dismissed.includes(i.id))

  const waiting = JSON.stringify(notifications ? items.map((i) => ({ id: i.id, text: details ? i.text : i.plain, to: i.to })) : [])
  useEffect(() => {
    notify(JSON.parse(waiting))
  }, [waiting])

  const dismiss = (id) => {
    const next = [...dismissed, id].slice(-200)
    writeJson(SEEN, next)
    setDismissed(next)
  }

  const shown = items.filter((i) => !i.elsewhere)
  if (shown.length === 0) return null
  return (
    <section className="rounded-2xl p-6 shadow-app border border-app-light bg-app-elevated">
      <h2 className="text-base font-semibold text-app mb-3">Reminders <span className="font-normal text-sm text-app-muted">· {format(now, 'd MMM')}</span></h2>
      <ul className="divide-y divide-app-light">
        {shown.map((i) => (
          <li key={i.id} className="flex items-center gap-2 text-sm">
            {i.to === '/' ? <span className="flex-1 min-w-0 py-2.5 text-app">{i.text}</span> : <Link to={i.to} className="flex-1 min-w-0 py-2.5 text-app hover:underline">{i.text}</Link>}
            <button type="button" onClick={() => dismiss(i.id)} aria-label={`Dismiss: ${i.text}`} className="p-2 rounded-lg text-app-muted hover:text-app hover:bg-app-muted">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
