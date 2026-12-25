import { useState } from 'react'
import RecurringModal from './RecurringModal'
import { useRecurring } from '../hooks/useRecurring'
import { api } from '../services/api'
import { addDuePayments } from '../services/recurring'
import { format } from 'date-fns'
import { isLocal } from '../services/mode'
import { formatCurrency, formatDate } from '../utils/helpers'
import { describeSchedule } from '../utils/recurring'

const iconButton = 'p-2.5 rounded-xl text-app-muted hover:text-app hover:bg-app-muted transition-colors'

export default function RecurringManager({ userId, onChanged }) {
  const { recurring, refetch } = useRecurring(userId)
  const [open, setOpen] = useState(null) // null, 'new' or the payment being edited

  const handleSaved = async () => {
    await addDuePayments(userId, { force: true })
    await refetch()
    onChanged?.()
  }

  const change = async (action) => {
    try {
      await action()
      await handleSaved()
    } catch (err) {
      alert(err.message)
    }
  }
  const handleSkip = (r) => {
    if (window.confirm(`Skip the payment on ${formatDate(r.nextDay)}?`)) change(() => api.recurring.skip(r.id))
  }
  const handlePause = (r) => change(() => api.recurring.setPaused(r.id, !r.paused, format(new Date(), 'yyyy-MM-dd')))

  const handleDelete = async (r) => {
    if (!window.confirm(`Stop "${r.note || r.categoryName}"? Transactions already added will be kept.`)) return
    try {
      await api.recurring.delete(r.id)
      refetch()
    } catch (err) {
      alert('Error stopping recurring payment: ' + err.message)
    }
  }

  return (
    <section className="bg-app-elevated rounded-2xl border border-app shadow-app overflow-hidden">
      <div className="px-6 py-4 border-b border-app-light">
        <h2 className="text-base font-semibold text-app">Recurring Payments</h2>
        <p className="text-sm text-app-muted mt-0.5">Rent, subscriptions, EMIs or salary, added for you on their due date</p>
      </div>
      <div className="p-6">
        {recurring.length > 0 && (
          <ul className="space-y-2 mb-4">
            {recurring.map((r) => (
              <li key={r.id} className="flex items-center gap-1 rounded-xl border border-app-light pl-4 pr-1 py-2">
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-app truncate">{r.note || r.categoryName}</p>
                  <p className="text-sm text-app-muted">
                    <span className={r.type === 'income' ? 'text-app-income' : ''}>{r.type === 'income' ? '+' : ''}{formatCurrency(r.amount)}</span>
                    {' '}{describeSchedule(r)} · {r.paused ? 'paused' : r.nextDay ? `next ${formatDate(r.nextDay)}` : 'finished'}
                  </p>
                  {isLocal() && (r.paused || r.nextDay) && (
                    <p className="mt-1 flex gap-4 text-sm font-medium">
                      {r.nextDay && <button type="button" onClick={() => handleSkip(r)} className="py-1 text-app-primary hover:underline">Skip next</button>}
                      <button type="button" onClick={() => handlePause(r)} className="py-1 text-app-primary hover:underline">{r.paused ? 'Resume' : 'Pause'}</button>
                    </p>
                  )}
                </div>
                <button type="button" onClick={() => setOpen(r)} className={iconButton} aria-label={`Edit ${r.note || r.categoryName}`} title="Edit">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                </button>
                <button type="button" onClick={() => handleDelete(r)} className={iconButton} aria-label={`Stop ${r.note || r.categoryName}`} title="Stop">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                </button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={() => setOpen('new')} className="px-4 py-2.5 rounded-xl text-white font-medium hover:opacity-90" style={{ backgroundColor: 'hsl(var(--color-primary))' }}>
          Add recurring payment
        </button>
      </div>
      {open && <RecurringModal item={open === 'new' ? null : open} onClose={() => setOpen(null)} onSaved={handleSaved} />}
    </section>
  )
}
