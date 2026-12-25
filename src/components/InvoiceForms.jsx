import { useState } from 'react'
import { format } from 'date-fns'
import Dropdown from './Dropdown'
import FormModal, { Field } from './FormModal'
import PrintSheet, { td, th } from './PrintSheet'
import { api } from '../services/api'
import { fieldClass } from '../utils/constants'
import { amountStep } from '../utils/currencies'
import { formatCurrency, formatDate } from '../utils/helpers'
import { invoiceTotals } from '../utils/invoices'

const today = () => format(new Date(), 'yyyy-MM-dd')
const emptyLine = { description: '', quantity: 1, price: '', taxPercent: '' }

export function InvoiceModal({ invoice, number, customers, onClose, onSaved }) {
  const [form, setForm] = useState(invoice ?? { number, customer: '', customerDetails: '', issueDay: today(), dueDay: '', lines: [emptyLine], discountPercent: '', notes: '' })
  const set = (name, value) => setForm((f) => ({ ...f, [name]: value }))
  const setLine = (index, name, value) => set('lines', form.lines.map((l, i) => (i === index ? { ...l, [name]: value } : l)))
  const input = (name) => ({ value: form[name], onChange: (e) => set(name, e.target.value), className: fieldClass })
  const line = (index, name, label) => ({ 'aria-label': `${label} of item ${index + 1}`, value: form.lines[index][name], onChange: (e) => setLine(index, name, e.target.value), className: fieldClass })

  // Choosing an earlier customer fills in their details
  const setCustomer = (e) => {
    const known = customers.find((c) => c.customer === e.target.value)
    setForm((f) => ({ ...f, customer: e.target.value, ...(known && { customerDetails: known.customerDetails }) }))
  }
  const save = async () => {
    await api.invoices.save(invoice?.id ?? null, form)
    await onSaved()
  }

  return (
    <FormModal title={invoice ? 'Edit Invoice' : 'New Invoice'} onSave={save} onClose={onClose}>
      <Field label="Invoice number *"><input type="text" required maxLength={40} {...input('number')} /></Field>
      <Field label="Customer *"><input type="text" required maxLength={100} list="invoice-customers" {...input('customer')} onChange={setCustomer} /></Field>
      <datalist id="invoice-customers">{customers.map((c) => <option key={c.customer} value={c.customer} />)}</datalist>
      <Field label="Customer's address and tax number"><textarea rows={2} maxLength={500} {...input('customerDetails')} /></Field>
      <Field label="Date *"><input type="date" required {...input('issueDay')} /></Field>
      <Field label="Due"><input type="date" {...input('dueDay')} /></Field>
      <fieldset className="space-y-3">
        <legend className="text-sm font-medium text-app mb-2">Items *</legend>
        {form.lines.map((l, i) => (
          <div key={i} className="space-y-2 rounded-xl border border-app-light p-3">
            <Field label="Description *"><input type="text" required maxLength={200} {...line(i, 'description', 'Description')} /></Field>
            <Field label="Price *"><input type="number" required step={amountStep()} min="0" {...line(i, 'price', 'Price')} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Quantity *"><input type="number" required step="0.001" min="0.001" {...line(i, 'quantity', 'Quantity')} /></Field>
              <Field label="Tax %"><input type="number" step="0.01" min="0" max="100" {...line(i, 'taxPercent', 'Tax %')} /></Field>
            </div>
            {form.lines.length > 1 && <button type="button" onClick={() => set('lines', form.lines.filter((_, x) => x !== i))} className="text-sm text-app-muted hover:text-app-expense">Remove item {i + 1}</button>}
          </div>
        ))}
        <button type="button" onClick={() => set('lines', [...form.lines, emptyLine])} className="text-sm font-medium text-app-primary hover:underline">+ Add item</button>
      </fieldset>
      <Field label="Discount %"><input type="number" step="0.01" min="0" max="100" placeholder="Optional" {...input('discountPercent')} /></Field>
      <Field label="Notes"><textarea rows={2} maxLength={500} placeholder="Payment terms, thank you message" {...input('notes')} /></Field>
      <p className="flex justify-between font-semibold text-app"><span>Total</span><span>{formatCurrency(invoiceTotals(form).total)}</span></p>
    </FormModal>
  )
}

export function PaidModal({ invoice, accounts, categories, onClose, onSaved }) {
  const [date, setDate] = useState(today())
  const [record, setRecord] = useState(true)
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '')
  const [categoryId, setCategoryId] = useState(categories.find((c) => c.isDefault)?.id ?? '')
  const save = async () => {
    await api.invoices.markPaid(invoice.id, { date, accountId: record ? accountId : '', categoryId })
    await onSaved()
  }
  return (
    <FormModal title={`${invoice.number} Paid`} onSave={save} onClose={onClose}>
      <Field label="Paid on *"><input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} /></Field>
      <label className="flex items-center gap-3 text-sm text-app">
        <input type="checkbox" checked={record} onChange={(e) => setRecord(e.target.checked)} className="w-5 h-5" style={{ accentColor: 'hsl(var(--color-primary))' }} />
        Add {formatCurrency(invoiceTotals(invoice).total)} as income
      </label>
      {record && (
        <>
          <Dropdown value={accountId} onChange={(v) => v && setAccountId(v)} options={accounts.map((a) => ({ value: a.id, label: a.name }))} />
          <Dropdown value={categoryId} onChange={setCategoryId} options={categories.map((c) => ({ value: c.id, label: c.name }))} placeholder="Select category" />
        </>
      )}
    </FormModal>
  )
}

export function PrintInvoice({ invoice, business, onDone }) {
  const totals = invoiceTotals(invoice)
  const summary = [
    ['Subtotal', totals.subtotal],
    totals.discount > 0 && [`Discount (${invoice.discountPercent}%)`, -totals.discount],
    ...totals.taxes.map((t) => [`Tax ${t.percent}%`, t.amount]),
  ].filter(Boolean)
  return (
    <PrintSheet fileName={`Invoice ${invoice.number}`} onDone={onDone}>
      <div className="flex justify-between gap-8 mb-8">
        <div>
          <p className="text-lg font-bold">{business.name}</p>
          <p className="whitespace-pre-line">{business.details}</p>
        </div>
        <div className="text-right">
          <h1 className="text-xl font-bold">Invoice {invoice.number}</h1>
          <p>Date: {formatDate(invoice.issueDay)}</p>
          {invoice.dueDay && <p>Due: {formatDate(invoice.dueDay)}</p>}
          <p className="font-bold">{invoice.paidDay ? `Paid ${formatDate(invoice.paidDay)}` : 'Unpaid'}</p>
        </div>
      </div>
      <p className="font-semibold">Bill to</p>
      <p>{invoice.customer}</p>
      <p className="whitespace-pre-line mb-6">{invoice.customerDetails}</p>
      <table className="w-full mb-4">
        <thead><tr><th className={th}>Item</th><th className={`${th} text-right`}>Quantity</th><th className={`${th} text-right`}>Price</th><th className={`${th} text-right`}>Tax</th><th className={`${th} text-right`}>Amount</th></tr></thead>
        <tbody>
          {totals.rows.map((l, i) => (
            <tr key={i} className="break-inside-avoid">
              <td className={td}>{l.description}</td>
              <td className={`${td} text-right`}>{l.quantity}</td>
              <td className={`${td} text-right`}>{formatCurrency(l.price)}</td>
              <td className={`${td} text-right`}>{l.taxPercent}%</td>
              <td className={`${td} text-right`}>{formatCurrency(l.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="ml-auto break-inside-avoid">
        <tbody>
          {summary.map(([label, amount]) => <tr key={label}><td className="pr-8 py-1">{label}</td><td className="text-right">{formatCurrency(amount)}</td></tr>)}
          <tr className="font-bold text-base"><td className="pr-8 py-1">Total</td><td className="text-right">{formatCurrency(totals.total)}</td></tr>
        </tbody>
      </table>
      <p className="whitespace-pre-line mt-8">{invoice.notes}</p>
    </PrintSheet>
  )
}
