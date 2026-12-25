import { useCallback, useEffect, useState } from 'react'
import Layout from '../components/Layout'
import { AccountModal, AdjustModal, TransferModal } from '../components/AccountForms'
import { PrintStatement, StatementModal } from '../components/StatementModal'
import HeroAmount from '../components/HeroAmount'
import ProgressBar from '../components/ProgressBar'
import { useAccounts } from '../hooks/useAccounts'
import { api } from '../services/api'
import { budgetLevel } from '../utils/budgets'
import { ACCOUNT_TYPE_LABELS } from '../utils/constants'
import { formatCurrency, formatDate } from '../utils/helpers'
import { sumAmounts } from '../utils/money'

const PAGE_SIZE = 20
const cardClass = 'rounded-2xl p-4 sm:p-6 shadow-app border border-app-light bg-app-elevated'
const buttonClass = 'px-3 py-2 rounded-xl text-sm font-medium border border-app text-app hover:bg-app-muted transition-colors disabled:opacity-50'

function CardDetails({ card, currency }) {
  const money = (amount) => formatCurrency(amount, currency)
  const rows = [
    card.limit !== null && ['Available credit', `${money(card.available)} of ${money(card.limit)}`],
    card.dueDate && ['Amount due', card.amountDue > 0 ? `${money(card.amountDue)} by ${formatDate(card.dueDate)}` : 'Nothing due'],
    card.dueDate && ['Next statement', formatDate(card.nextStatementDate)],
  ].filter(Boolean)
  if (rows.length === 0) return null
  return (
    <dl className="mt-3 space-y-1 text-sm">
      {card.limit !== null && <ProgressBar percent={(card.outstanding / card.limit) * 100} color={budgetLevel((card.outstanding / card.limit) * 100).color} label="Credit used" />}
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-3">
          <dt className="text-app-muted">{label}</dt>
          <dd className="text-app text-right">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Activity({ account, onChanged }) {
  const [items, setItems] = useState(null)
  const [visible, setVisible] = useState(PAGE_SIZE)

  const load = useCallback(() => api.accounts.activity(account.id).then(setItems, (err) => alert(err.message)), [account.id])
  // The balance changes whenever there is something new to show
  useEffect(() => {
    load()
  }, [load, account.balance])

  const remove = async (item) => {
    if (!window.confirm({ transfer: 'Delete this transfer? It will be removed from both accounts.', loan: "Delete this payment? It will be removed from the person's ledger too.", adjustment: 'Delete this adjustment?' }[item.type])) return
    try {
      await api.transactions.delete(item.id)
      await Promise.all([load(), onChanged()])
    } catch (err) {
      alert(err.message)
    }
  }

  if (!items) return null
  return (
    <section className={cardClass}>
      <h2 className="text-base font-semibold text-app mb-2">{account.name} history</h2>
      {items.length === 0 && <p className="py-8 text-center text-app-muted">Nothing here yet. Income, spending and transfers for this account will show up here.</p>}
      <ul className="divide-y divide-app-light">
        {items.slice(0, visible).map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3 py-3">
            <div className="flex-1 min-w-0">
              <p className="font-medium text-app truncate">{item.title}</p>
              <p className="text-sm text-app-muted truncate">{[formatDate(item.date), item.note].filter(Boolean).join(' · ')}</p>
            </div>
            <span className={`font-semibold ${item.amount < 0 ? 'text-app' : 'text-app-income'}`}>
              {item.amount < 0 ? '-' : '+'}{formatCurrency(Math.abs(item.amount), account.currency)}
            </span>
            {['transfer', 'adjustment', 'loan'].includes(item.type) && (
              <button type="button" onClick={() => remove(item)} className="px-2 py-1.5 rounded-lg text-sm text-app-muted hover:text-app-expense hover:bg-app-muted">Delete</button>
            )}
          </li>
        ))}
      </ul>
      {items.length > visible && (
        <button type="button" onClick={() => setVisible((n) => n + PAGE_SIZE)} className="w-full mt-2 py-2.5 rounded-xl text-sm font-medium text-app-muted hover:bg-app-muted">
          Show more ({items.length - visible} left)
        </button>
      )}
    </section>
  )
}

export default function Accounts() {
  const { accounts, error, refetch } = useAccounts()
  const [modal, setModal] = useState(null) // { kind, account }
  const [statement, setStatement] = useState(null)
  const [selectedId, setSelectedId] = useState(null)

  const open = accounts.filter((a) => !a.closed)
  const selected = accounts.find((a) => a.id === selectedId) ?? open[0]
  const close = () => setModal(null)

  const setClosed = async (account, closed) => {
    if (closed && !window.confirm(`Close ${account.name}? Its history is kept, and you can open it again.`)) return
    try {
      await api.accounts.setClosed(account.id, closed)
      await refetch()
    } catch (err) {
      alert(err.message)
    }
  }

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <h1 className="text-2xl lg:text-3xl font-bold text-app">Accounts</h1>
          <div className="flex gap-2">
            <button type="button" onClick={() => setModal({ kind: 'transfer' })} disabled={open.length < 2} className={buttonClass}>Transfer</button>
            <button type="button" onClick={() => setModal({ kind: 'account' })} className="px-4 py-2 rounded-xl text-sm font-medium text-white" style={{ backgroundColor: 'hsl(var(--color-primary))' }}>+ Add Account</button>
          </div>
        </div>
        {error && <p role="alert" className="text-app-expense">Your accounts couldn't be loaded: {error.message}</p>}

        <section className="hero rounded-3xl p-6 sm:p-8">
          <p className="text-sm hero-muted">Total balance</p>
          <div className="@container"><HeroAmount>{formatCurrency(sumAmounts(accounts.map((a) => a.mainBalance)))}</HeroAmount></div>
          {accounts.some((a) => a.foreign) && <p className="mt-3 text-sm hero-muted">Other currencies are converted at your saved rates. You can change them in Settings.</p>}
        </section>

        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...open, ...accounts.filter((a) => a.closed)].map((a) => (
            <li key={a.id} className={`${cardClass} ${a.closed ? 'opacity-70' : ''}`} style={a.id === selected?.id ? { borderColor: 'hsl(var(--color-primary))' } : {}}>
              <button type="button" onClick={() => setSelectedId(a.id)} aria-pressed={a.id === selected?.id} className="w-full text-left">
                <span className="block font-medium text-app truncate">{a.name}</span>
                <span className="block text-sm text-app-muted">{ACCOUNT_TYPE_LABELS[a.type]}{a.closed && ' · Closed'}</span>
                <span className={`block mt-2 font-display text-2xl font-bold ${a.balance < 0 ? 'text-app-expense' : 'text-app'}`}>{formatCurrency(a.balance, a.currency)}</span>
                {a.foreign && <span className="block text-sm text-app-muted">About {formatCurrency(a.mainBalance)}</span>}
              </button>
              {a.card && !a.closed && <CardDetails card={a.card} currency={a.currency} />}
              <div className="mt-3 flex flex-wrap gap-2">
                {!a.closed && <button type="button" onClick={() => setModal({ kind: 'account', account: a })} className={buttonClass}>Edit</button>}
                {!a.closed && <button type="button" onClick={() => setModal({ kind: 'adjust', account: a })} className={buttonClass}>Correct balance</button>}
                <button type="button" onClick={() => setModal({ kind: 'statement', account: a })} className={buttonClass}>Statement</button>
                <button type="button" onClick={() => setClosed(a, !a.closed)} className={buttonClass}>{a.closed ? 'Open again' : 'Close'}</button>
              </div>
            </li>
          ))}
        </ul>

        {selected && <Activity key={selected.id} account={selected} onChanged={refetch} />}
      </div>

      {modal?.kind === 'account' && <AccountModal account={modal.account} onClose={close} onSaved={refetch} />}
      {modal?.kind === 'adjust' && <AdjustModal account={modal.account} onClose={close} onSaved={refetch} />}
      {modal?.kind === 'statement' && <StatementModal account={modal.account} onClose={close} onReady={setStatement} />}
      {statement && <PrintStatement {...statement} onDone={() => setStatement(null)} />}
      {modal?.kind === 'transfer' && <TransferModal accounts={open} onClose={close} onSaved={refetch} />}
    </Layout>
  )
}
