import { useState } from 'react'
import { format } from 'date-fns'
import Dropdown from './Dropdown'
import FormModal, { Field } from './FormModal'
import { amountStep } from '../utils/currencies'
import { api } from '../services/api'
import { formatCurrency } from '../utils/helpers'
import { fieldClass } from '../utils/constants'

const today = () => format(new Date(), 'yyyy-MM-dd')

function useForm(initial) {
  const [form, setForm] = useState(initial)
  const input = (name) => ({ value: form[name], onChange: (e) => setForm((f) => ({ ...f, [name]: e.target.value })), className: fieldClass })
  return { form, input, set: (name) => (value) => setForm((f) => ({ ...f, [name]: value })) }
}

// Read when a form opens, because it depends on the profile's currency
const amountProps = () => ({ type: 'number', step: amountStep(), min: amountStep(), required: true, placeholder: '0.00' })

export function GoalModal({ goal, onClose, onSaved }) {
  const { form, input } = useForm({ name: goal?.name ?? '', target: goal?.target ?? '', deadline: goal?.deadline ?? '' })
  const save = async () => {
    await api.goals.save(goal?.id ?? null, form)
    await onSaved()
  }
  return (
    <FormModal title={goal ? 'Edit Goal' : 'Add Goal'} onSave={save} onClose={onClose}>
      <Field label="Name *"><input type="text" required maxLength={60} placeholder="Goa trip" {...input('name')} /></Field>
      <Field label="Target amount *"><input {...amountProps()} {...input('target')} /></Field>
      <Field label="Deadline (optional)"><input type="date" {...input('deadline')} /></Field>
    </FormModal>
  )
}

export function GoalMoneyModal({ goal, withdraw, onClose, onSaved }) {
  const { form, input } = useForm({ amount: '', date: today() })
  const save = async () => {
    await api.goals.addEntry(goal.id, { ...form, withdraw })
    await onSaved()
  }
  return (
    <FormModal title={`${withdraw ? 'Take from' : 'Add to'} ${goal.name}`} onSave={save} onClose={onClose}>
      <Field label="Amount *"><input {...amountProps()} {...input('amount')} /></Field>
      <Field label="Date *"><input type="date" required {...input('date')} /></Field>
      <p className="text-sm text-app-muted">
        {withdraw ? `${formatCurrency(goal.saved)} is set aside.` : 'This sets money aside in your plan.'} Your account balances don't change.
      </p>
    </FormModal>
  )
}

export function PersonModal({ person, onClose, onSaved }) {
  const { form, input, set } = useForm({ name: person?.name ?? '', dueDay: person?.dueDay ?? '', amount: '', owes: 'them' })
  const save = async () => {
    const openingBalance = form.owes === 'me' && form.amount ? `-${form.amount}` : form.amount
    await api.people.save(person?.id ?? null, { ...form, openingBalance })
    await onSaved()
  }
  return (
    <FormModal title={person ? 'Edit Person' : 'Add Person'} onSave={save} onClose={onClose}>
      <Field label="Name *"><input type="text" required maxLength={60} {...input('name')} /></Field>
      {!person && (
        <>
          <Field label="Already owed (optional)"><input {...amountProps()} required={false} {...input('amount')} /></Field>
          {form.amount && <Dropdown value={form.owes} onChange={(v) => v && set('owes')(v)} options={[{ value: 'them', label: 'They owe me' }, { value: 'me', label: 'I owe them' }]} />}
        </>
      )}
      <Field label="Due date (optional)"><input type="date" {...input('dueDay')} /></Field>
    </FormModal>
  )
}

export function LoanModal({ person, gave, accounts, onClose, onSaved }) {
  const { form, input, set } = useForm({ amount: '', date: today(), accountId: accounts[0]?.id ?? '', note: '' })
  const save = async () => {
    await api.people.addEntry(person.id, { ...form, gave })
    await onSaved()
  }
  return (
    <FormModal title={gave ? `Gave money to ${person.name}` : `Got money from ${person.name}`} onSave={save} onClose={onClose}>
      <Field label="Amount *"><input {...amountProps()} {...input('amount')} /></Field>
      <div>
        <span className="block text-sm font-medium text-app mb-2">{gave ? 'Paid from *' : 'Received in *'}</span>
        <Dropdown value={form.accountId} onChange={(v) => v && set('accountId')(v)} options={accounts.map((a) => ({ value: a.id, label: a.name }))} />
      </div>
      <Field label="Date *"><input type="date" required {...input('date')} /></Field>
      <Field label="Note"><input type="text" placeholder="Optional note" {...input('note')} /></Field>
    </FormModal>
  )
}
