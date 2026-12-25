import { useState } from 'react'
import { format } from 'date-fns'
import Dropdown from './Dropdown'
import FormModal, { Field } from './FormModal'
import { api } from '../services/api'
import { ACCOUNT_TYPE_LABELS, fieldClass } from '../utils/constants'
import { amountStep, currencyOptions, getMainCurrency } from '../utils/currencies'
import { formatCurrency } from '../utils/helpers'

const labelClass = 'block text-sm font-medium text-app mb-2'
const today = () => format(new Date(), 'yyyy-MM-dd')

export function AccountModal({ account, onClose, onSaved }) {
  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState(account?.type ?? 'bank')
  const [openingBalance, setOpeningBalance] = useState('')
  const [currency, setCurrency] = useState(account?.currency ?? getMainCurrency())
  const [rate, setRate] = useState('')
  const foreign = currency !== getMainCurrency()
  const [card, setCard] = useState({ limit: account?.card?.limit ?? '', statementDay: account?.card?.statementDay ?? '', dueDay: account?.card?.dueDay ?? '' })
  const cardInput = (name) => ({ type: 'number', value: card[name], onChange: (e) => setCard((c) => ({ ...c, [name]: e.target.value })), className: fieldClass })

  const save = async () => {
    await api.accounts.save(account?.id ?? null, { name, type, openingBalance, currency, rate, ...card })
    await onSaved()
  }

  return (
    <FormModal title={account ? 'Edit Account' : 'Add Account'} action="Save" onSave={save} onClose={onClose}>
      <Field label="Name *">
        <input type="text" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} placeholder="HDFC savings" />
      </Field>
      <div>
        <span className={labelClass}>Type *</span>
        <Dropdown value={type} onChange={(v) => v && setType(v)} options={Object.entries(ACCOUNT_TYPE_LABELS).map(([value, label]) => ({ value, label }))} />
      </div>
      {type === 'card' && (
        <>
          <Field label="Credit limit"><input step={amountStep(currency)} min={amountStep(currency)} placeholder="Optional" {...cardInput('limit')} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Statement day"><input min="1" max="31" placeholder="1 to 31" {...cardInput('statementDay')} /></Field>
            <Field label="Payment due day"><input min="1" max="31" placeholder="1 to 31" {...cardInput('dueDay')} /></Field>
          </div>
        </>
      )}
      {!account && (
        <div>
          <span className={labelClass}>Currency *</span>
          <Dropdown value={currency} onChange={(v) => v && setCurrency(v)} options={currencyOptions} />
          <span className="block mt-1.5 text-sm text-app-muted">This can't be changed later.</span>
        </div>
      )}
      {!account && foreign && (
        <Field label={`Exchange rate: 1 ${currency} in ${getMainCurrency()} *`}>
          <input type="number" step="any" min="0" required value={rate} onChange={(e) => setRate(e.target.value)} className={fieldClass} />
        </Field>
      )}
      {!account && (
        <Field label="Balance now">
          <input type="number" step={amountStep(currency)} value={openingBalance} onChange={(e) => setOpeningBalance(e.target.value)} className={fieldClass} placeholder="0.00" />
          <span className="block mt-1.5 text-sm text-app-muted">For money you owe, such as on a credit card, use a minus: -5000</span>
        </Field>
      )}
    </FormModal>
  )
}

export function TransferModal({ accounts, onClose, onSaved }) {
  const [form, setForm] = useState({ fromId: accounts[0]?.id ?? '', toId: accounts[1]?.id ?? '', amount: '', received: '', date: today(), note: '' })
  const [from, to] = [form.fromId, form.toId].map((id) => accounts.find((a) => a.id === id))
  const differs = from && to && from.currency !== to.currency
  const set = (name) => (value) => setForm((f) => ({ ...f, [name]: value }))
  const options = accounts.map((a) => ({ value: a.id, label: `${a.name} (${formatCurrency(a.balance, a.currency)})` }))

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
      <Field label={differs ? `Amount sent (${from.currency}) *` : 'Amount *'}>
        <input type="number" step={amountStep(from?.currency)} min={amountStep(from?.currency)} required value={form.amount} onChange={(e) => set('amount')(e.target.value)} className={fieldClass} placeholder="0.00" />
      </Field>
      {differs && (
        <Field label={`Amount received (${to.currency}) *`}>
          <input type="number" step={amountStep(to.currency)} min={amountStep(to.currency)} required value={form.received} onChange={(e) => set('received')(e.target.value)} className={fieldClass} placeholder="0.00" />
        </Field>
      )}
      <Field label="Date *">
        <input type="date" required value={form.date} onChange={(e) => set('date')(e.target.value)} className={fieldClass} />
      </Field>
      <Field label="Note">
        <input type="text" value={form.note} onChange={(e) => set('note')(e.target.value)} className={fieldClass} placeholder="Optional note" />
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
      <Field label={`Actual balance of ${account.name} (${account.currency}) *`}>
        <input type="number" step={amountStep(account.currency)} required value={balance} onChange={(e) => setBalance(e.target.value)} className={fieldClass} />
      </Field>
      <p className="text-sm text-app-muted">The difference is recorded in the account's history. It isn't counted as income or spending.</p>
    </FormModal>
  )
}
