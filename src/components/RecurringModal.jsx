import { useState } from 'react'
import { format } from 'date-fns'
import Modal from './Modal'
import Dropdown from './Dropdown'
import { useCategories } from '../hooks/useCategories'
import { api } from '../services/api'
import { PAYMENT_METHODS } from '../utils/constants'

const labelClass = 'block text-sm font-medium text-app mb-2'
const inputClass =
  'w-full px-4 py-2.5 rounded-xl border border-app bg-app-elevated text-app placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.25)] focus:border-[hsl(var(--color-primary))]'

// Give it a new key each time it opens, so that the form starts fresh
export default function RecurringModal({ item, onClose, onSaved }) {
  const [form, setForm] = useState(() => ({
    type: 'expense',
    amount: '',
    categoryId: '',
    note: '',
    paymentMethod: '',
    frequency: 'monthly',
    startDay: format(new Date(), 'yyyy-MM-dd'),
    endDay: '',
    ...item,
  }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const { categories: available, loading } = useCategories(form.type)
  // Keep showing the payment's category if it has since been deleted
  const categories =
    item && !loading && !available.some((c) => c.id === item.categoryId)
      ? [...available, { id: item.categoryId, name: item.categoryName }]
      : available

  const set = (name) => (value) => setForm((f) => ({ ...f, [name]: value }))
  const today = format(new Date(), 'yyyy-MM-dd')

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.categoryId) return setError('Category is required')
    if (form.endDay && form.endDay < form.startDay) return setError('The last date must be after the first date')
    setSaving(true)
    setError('')
    try {
      if (item) await api.recurring.update(item.id, form)
      else await api.recurring.create(form)
      await onSaved()
      onClose()
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <Modal isOpen onClose={onClose} title={`${item ? 'Edit' : 'Add'} Recurring Payment`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {!item && (
          <div className="flex gap-2">
            {['expense', 'income'].map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={form.type === t}
                onClick={() => setForm((f) => ({ ...f, type: t, categoryId: '', paymentMethod: '' }))}
                className={`flex-1 py-2.5 rounded-xl text-sm font-medium border ${form.type === t ? 'text-white border-transparent' : 'text-app border-app hover:bg-app-muted'}`}
                style={form.type === t ? { backgroundColor: 'hsl(var(--color-primary))' } : {}}
              >
                {t === 'expense' ? 'Expense' : 'Income'}
              </button>
            ))}
          </div>
        )}
        <label className="block">
          <span className={labelClass}>Amount *</span>
          <input type="number" step="0.01" min="0.01" required value={form.amount} onChange={(e) => set('amount')(e.target.value)} className={inputClass} placeholder="0.00" />
        </label>
        <div>
          <span className={labelClass}>Category *</span>
          <Dropdown value={form.categoryId} onChange={set('categoryId')} options={categories.map((c) => ({ value: c.id, label: c.name }))} placeholder="Select category" disabled={loading} />
        </div>
        <label className="block">
          <span className={labelClass}>Name or note</span>
          <input type="text" value={form.note} onChange={(e) => set('note')(e.target.value)} className={inputClass} placeholder="e.g. House rent, Netflix, Bike EMI" />
        </label>
        {!item && (
          <>
            <div>
              <span className={labelClass}>Repeats *</span>
              <div className="flex gap-2">
                {[['weekly', 'Weekly'], ['monthly', 'Monthly'], ['yearly', 'Yearly']].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={form.frequency === value}
                    onClick={() => set('frequency')(value)}
                    className={`flex-1 py-2.5 rounded-xl text-sm font-medium border ${form.frequency === value ? 'text-white border-transparent' : 'text-app border-app hover:bg-app-muted'}`}
                    style={form.frequency === value ? { backgroundColor: 'hsl(var(--color-primary))' } : {}}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <label className="block">
              <span className={labelClass}>First date *</span>
              <input type="date" required value={form.startDay} onChange={(e) => set('startDay')(e.target.value)} className={inputClass} />
              {form.startDay && form.startDay < today && (
                <span className="block mt-1.5 text-sm text-app-muted">Payments since this date will be added too.</span>
              )}
            </label>
          </>
        )}
        <label className="block">
          <span className={labelClass}>Last date (optional, e.g. for an EMI)</span>
          <input type="date" min={form.startDay} value={form.endDay} onChange={(e) => set('endDay')(e.target.value)} className={inputClass} />
        </label>
        {form.type === 'expense' && (
          <div>
            <span className={labelClass}>Payment Method</span>
            <Dropdown value={form.paymentMethod} onChange={set('paymentMethod')} options={PAYMENT_METHODS.map((m) => ({ value: m, label: m }))} placeholder="Select payment method" />
          </div>
        )}
        {item && <p className="text-sm text-app-muted">Changes apply to future payments only.</p>}
        {error && <p className="text-sm" role="alert" style={{ color: 'hsl(var(--color-error))' }}>{error}</p>}
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-xl font-medium border border-app text-app-muted hover:bg-app-muted transition-colors">Cancel</button>
          <button type="submit" disabled={saving} className="flex-1 py-2.5 rounded-xl font-medium text-white disabled:opacity-50" style={{ backgroundColor: 'hsl(var(--color-primary))' }}>
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
