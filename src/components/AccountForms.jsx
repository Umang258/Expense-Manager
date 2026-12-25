import { useState } from 'react'
import { format } from 'date-fns'
import Dropdown from './Dropdown'
import Modal from './Modal'
import { api } from '../services/api'
import { ACCOUNT_TYPE_LABELS } from '../utils/constants'
import { formatCurrency } from '../utils/helpers'

const labelClass = 'block text-sm font-medium text-app mb-2'
const inputClass =
  'w-full px-4 py-2.5 rounded-xl border border-app bg-app-elevated text-app placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.25)] focus:border-[hsl(var(--color-primary))]'

const today = () => format(new Date(), 'yyyy-MM-dd')

function Field({ label, children }) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      {children}
    </label>
  )
}

function FormModal({ title, action, onSave, onClose, children }) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSave()
      onClose()
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <Modal isOpen onClose={onClose} title={title}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {children}
        {error && <p role="alert" className="text-sm" style={{ color: 'hsl(var(--color-error))' }}>{error}</p>}
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-xl font-medium border border-app text-app-muted hover:bg-app-muted transition-colors">Cancel</button>
          <button type="submit" disabled={saving} className="flex-1 py-2.5 rounded-xl font-medium text-white disabled:opacity-50" style={{ backgroundColor: 'hsl(var(--color-primary))' }}>
            {saving ? 'Saving...' : action}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function AccountModal({ account, onClose, onSaved }) {
  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState(account?.type ?? 'bank')
  const [openingBalance, setOpeningBalance] = useState('')

  const save = async () => {
    await api.accounts.save(account?.id ?? null, { name, type, openingBalance })
    await onSaved()
  }

  return (
    <FormModal title={account ? 'Edit Account' : 'Add Account'} action="Save" onSave={save} onClose={onClose}>
      <Field label="Name *">
        <input type="text" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="HDFC savings" />
      </Field>
      <div>
        <span className={labelClass}>Type *</span>
        <Dropdown value={type} onChange={(v) => v && setType(v)} options={Object.entries(ACCOUNT_TYPE_LABELS).map(([value, label]) => ({ value, label }))} />
      </div>
      {!account && (
        <Field label="Balance now">
          <input type="number" step="0.01" value={openingBalance} onChange={(e) => setOpeningBalance(e.target.value)} className={inputClass} placeholder="0.00" />
          <span className="block mt-1.5 text-sm text-app-muted">For money you owe, such as on a credit card, use a minus: -5000</span>
        </Field>
      )}
    </FormModal>
  )
}

export function TransferModal({ accounts, onClose, onSaved }) {
  const [form, setForm] = useState({ fromId: accounts[0]?.id ?? '', toId: accounts[1]?.id ?? '', amount: '', date: today(), note: '' })
  const set = (name) => (value) => setForm((f) => ({ ...f, [name]: value }))
  const options = accounts.map((a) => ({ value: a.id, label: `${a.name} (${formatCurrency(a.balance)})` }))

  const save = async () => {
    await api.accounts.transfer(form)
    await onSaved()
  }

  return (
    <FormModal title="Transfer Money" action="Transfer" onSave={save} onClose={onClose}>
      <div>
        <span className={labelClass}>From *</span>
        <Dropdown value={form.fromId} onChange={set('fromId')} options={options} placeholder="Select account" />
      </div>
      <div>
        <span className={labelClass}>To *</span>
        <Dropdown value={form.toId} onChange={set('toId')} options={options} placeholder="Select account" />
      </div>
      <Field label="Amount *">
        <input type="number" step="0.01" min="0.01" required value={form.amount} onChange={(e) => set('amount')(e.target.value)} className={inputClass} placeholder="0.00" />
      </Field>
      <Field label="Date *">
        <input type="date" required value={form.date} onChange={(e) => set('date')(e.target.value)} className={inputClass} />
      </Field>
      <Field label="Note">
        <input type="text" value={form.note} onChange={(e) => set('note')(e.target.value)} className={inputClass} placeholder="Optional note" />
      </Field>
    </FormModal>
  )
}

export function AdjustModal({ account, onClose, onSaved }) {
  const [balance, setBalance] = useState(String(account.balance))

  const save = async () => {
    await api.accounts.adjust(account.id, { balance, date: today() })
    await onSaved()
  }

  return (
    <FormModal title="Correct Balance" action="Save" onSave={save} onClose={onClose}>
      <Field label={`Actual balance of ${account.name} *`}>
        <input type="number" step="0.01" required value={balance} onChange={(e) => setBalance(e.target.value)} className={inputClass} />
      </Field>
      <p className="text-sm text-app-muted">The difference is recorded in the account's history. It isn't counted as income or spending.</p>
    </FormModal>
  )
}
