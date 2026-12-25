import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { format } from 'date-fns'
import Layout from '../components/Layout'
import { InvoiceModal, PaidModal, PrintInvoice } from '../components/InvoiceForms'
import { useAccounts } from '../hooks/useAccounts'
import { useCategories } from '../hooks/useCategories'
import { useList } from '../hooks/useList'
import { isNative } from '../services/platform'
import { canAdd } from '../utils/plan'
import PremiumNote from '../components/PremiumNote'
import { api } from '../services/api'
import { formatCurrency, formatDate } from '../utils/helpers'
import { invoiceStatus, invoiceTotals, nextInvoiceNumber } from '../utils/invoices'
import { sumAmounts } from '../utils/money'
import { amountsHidden } from '../utils/privacy'

const FILTERS = { all: 'All', unpaid: 'Unpaid', overdue: 'Overdue', paid: 'Paid' }
const buttonClass = 'px-3 py-2 rounded-xl text-sm font-medium border border-app text-app hover:bg-app-muted transition-colors disabled:opacity-50'

export default function Invoices() {
  const [invoices, refetch] = useList('invoices')
  const { accounts } = useAccounts()
  const { categories } = useCategories('income')
  const [business, setBusiness] = useState(null)
  const [filter, setFilter] = useState('all')
  const [modal, setModal] = useState(null) // { kind, invoice }
  const [printing, setPrinting] = useState(null)
  const today = format(new Date(), 'yyyy-MM-dd')
  const items = invoices.map((i) => ({ ...i, total: invoiceTotals(i).total, status: invoiceStatus(i, today) }))
  const unpaid = items.filter((i) => i.status !== 'paid')
  const shown = items.filter((i) => filter === 'all' || i.status === filter || (filter === 'unpaid' && i.status === 'overdue'))
  const customers = [...new Map([...invoices].reverse().map((i) => [i.customer, i])).values()]
  const close = useCallback(() => setModal(null), [])
  const run = (action) => action().then(refetch, (err) => alert(err.message))

  useEffect(() => {
    api.profiles.settings().then((s) => setBusiness(s.business), (err) => console.error('Could not load invoice details:', err.message))
  }, [])

  const share = async (i) => {
    const text = [`Invoice ${i.number}${business.name && ` from ${business.name}`}`, `For: ${i.customer}`, `Total: ${formatCurrency(i.total)}`, i.paidDay ? `Paid ${formatDate(i.paidDay)}` : i.dueDay && `Due: ${formatDate(i.dueDay)}`, business.details].filter(Boolean).join('\n')
    try {
      if (isNative) await (await import('../native/device')).shareText(`Invoice ${i.number}`, text)
      else if (navigator.share) await navigator.share({ title: `Invoice ${i.number}`, text })
      else {
        await navigator.clipboard.writeText(text)
        alert('Copied. You can paste it into a message.')
      }
    } catch (err) {
      if (err.name !== 'AbortError') alert("This couldn't be shared.") // AbortError: closed by the user
    }
  }

  const hidden = amountsHidden()
  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl lg:text-3xl font-bold text-app">Invoices</h1>
          {canAdd('invoices') ? <button type="button" onClick={() => setModal({ kind: 'edit' })} className="px-4 py-2.5 rounded-xl text-sm font-medium text-white bg-app-primary">+ New Invoice</button> : <PremiumNote />}
        </div>
        {business && !business.name && <p className="text-sm text-app-muted">Add your name, address and payment details in <Link to="/settings" className="text-app-primary hover:underline">Settings</Link>, so they appear on your invoices.</p>}
        <section className="rounded-2xl p-6 shadow-app border border-app-light bg-app-elevated">
          <p className="text-sm font-medium text-app-muted">Waiting for payment</p>
          <p className="mt-1 text-2xl font-bold text-app">{formatCurrency(sumAmounts(unpaid.map((i) => i.total)))}</p>
        </section>
        <div className="flex flex-wrap gap-2">
          {Object.entries(FILTERS).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={`px-3 py-2 rounded-xl text-sm font-medium ${filter === key ? 'text-white bg-app-primary' : 'text-app-muted hover:bg-app-muted'}`}>{label}</button>
          ))}
        </div>
        {shown.length === 0 && <p className="rounded-2xl p-12 text-center border border-app-light bg-app-elevated text-app-muted">{invoices.length === 0 ? 'No invoices yet.' : 'No invoices here.'}</p>}
        {hidden && shown.length > 0 && <p className="text-sm text-app-muted">Show amounts to save or share an invoice.</p>}
        <ul className="space-y-3">
          {shown.map((i) => (
            <li key={i.id} className="rounded-2xl p-4 border border-app-light bg-app-elevated shadow-app">
              <div className="flex justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-app truncate">{i.customer}</p>
                  <p className="text-sm text-app-muted">{i.number} · {formatDate(i.issueDay)}</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-app">{formatCurrency(i.total)}</p>
                  <p className={`text-sm font-medium ${{ paid: 'text-app-income', overdue: 'text-app-expense', unpaid: 'text-app-muted' }[i.status]}`}>
                    {i.status === 'paid' ? `Paid ${formatDate(i.paidDay)}` : i.status === 'overdue' ? `Overdue since ${formatDate(i.dueDay)}` : i.dueDay ? `Due ${formatDate(i.dueDay)}` : 'Unpaid'}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={hidden || !business} onClick={() => setPrinting(i)} className={buttonClass}>Save as PDF</button>
                <button type="button" disabled={hidden || !business} onClick={() => share(i)} className={buttonClass}>Share</button>
                {i.paidDay ? (
                  <button type="button" onClick={() => window.confirm(`Mark ${i.number} as unpaid?${i.transactionId ? ' The income added for it will be removed.' : ''}`) && run(() => api.invoices.markUnpaid(i.id))} className={buttonClass}>Mark unpaid</button>
                ) : (
                  <>
                    <button type="button" onClick={() => setModal({ kind: 'paid', invoice: i })} className={buttonClass}>Mark paid</button>
                    <button type="button" onClick={() => setModal({ kind: 'edit', invoice: i })} className={buttonClass}>Edit</button>
                  </>
                )}
                <button type="button" onClick={() => window.confirm(`Delete invoice ${i.number}?${i.transactionId ? ' The income added for it is kept.' : ''}`) && run(() => api.invoices.delete(i.id))} className={buttonClass}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      </div>
      {modal?.kind === 'edit' && <InvoiceModal invoice={modal.invoice} number={nextInvoiceNumber(invoices)} customers={customers} onClose={close} onSaved={refetch} />}
      {modal?.kind === 'paid' && <PaidModal invoice={modal.invoice} accounts={accounts.filter((a) => !a.closed && !a.foreign)} categories={categories} onClose={close} onSaved={refetch} />}
      {printing && <PrintInvoice invoice={printing} business={business} onDone={() => setPrinting(null)} />}
    </Layout>
  )
}
