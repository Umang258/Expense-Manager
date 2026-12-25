import { useState } from 'react'
import { format, startOfMonth } from 'date-fns'
import FormModal, { Field } from './FormModal'
import PrintSheet, { td, th } from './PrintSheet'
import { api } from '../services/api'
import { fieldClass } from '../utils/constants'
import { formatCurrency, formatDate } from '../utils/helpers'

export function StatementModal({ account, onClose, onReady }) {
  const [from, setFrom] = useState(format(startOfMonth(new Date()), 'yyyy-MM-dd'))
  const [to, setTo] = useState(format(new Date(), 'yyyy-MM-dd'))
  const save = async () => onReady({ account, from, to, ...(await api.accounts.statement(account.id, from, to)) })
  return (
    <FormModal title={`${account.name} Statement`} action="Save as PDF" onSave={save} onClose={onClose}>
      <Field label="From *"><input type="date" required value={from} onChange={(e) => setFrom(e.target.value)} className={fieldClass} /></Field>
      <Field label="To *"><input type="date" required value={to} onChange={(e) => setTo(e.target.value)} className={fieldClass} /></Field>
      <p className="text-sm text-app-muted">Your browser's print window opens. Choose "Save as PDF" there.</p>
    </FormModal>
  )
}

export function PrintStatement({ account, from, to, opening, closing, rows, onDone }) {
  const money = (amount) => formatCurrency(amount, account.currency)
  return (
    <PrintSheet fileName={`${account.name} ${from} to ${to}`} onDone={onDone}>
      <h1 className="text-xl font-bold">{account.name} statement</h1>
      <p className="mb-6">{formatDate(from)} to {formatDate(to)} · {account.currency} · Made from records kept by the user, not by a bank</p>
      <table className="w-full">
        <thead><tr><th className={th}>Date</th><th className={th}>Details</th><th className={`${th} text-right`}>Amount</th><th className={`${th} text-right`}>Balance</th></tr></thead>
        <tbody>
          <tr><td className={td} colSpan={3}>Opening balance</td><td className={`${td} text-right`}>{money(opening)}</td></tr>
          {rows.map((r) => (
            <tr key={r.id} className="break-inside-avoid">
              <td className={`${td} whitespace-nowrap`}>{r.date}</td>
              <td className={td}>{[r.title, r.note].filter(Boolean).join(' · ')}</td>
              <td className={`${td} text-right whitespace-nowrap`}>{r.amount > 0 ? '+' : ''}{money(r.amount)}</td>
              <td className={`${td} text-right whitespace-nowrap`}>{money(r.balance)}</td>
            </tr>
          ))}
          <tr className="font-bold"><td className={td} colSpan={3}>Closing balance</td><td className={`${td} text-right`}>{money(closing)}</td></tr>
        </tbody>
      </table>
    </PrintSheet>
  )
}
