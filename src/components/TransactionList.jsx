import { useState } from 'react'
import { format } from 'date-fns'
import CategoryIcon from './CategoryIcon'
import Dropdown from './Dropdown'
import { formatCurrency, formatDate } from '../utils/helpers'
import { amountsHidden } from '../utils/privacy'
import { sumAmounts } from '../utils/money'
import { saveCsv } from '../services/files'
import { filterTransactions, getDateRange } from '../utils/transactions'

const PAGE_SIZE = 20
const inputClass =
  'px-4 py-2.5 rounded-xl border border-app bg-app-elevated text-app text-sm placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.25)] focus:border-[hsl(var(--color-primary))]'

export default function TransactionList({ transactions, categories, accounts = [], onEdit, onDelete }) {
  const [filters, setFilters] = useState({ type: 'all', categoryId: '', accountId: '', search: '' })
  const [preset, setPreset] = useState('month')
  const [custom, setCustom] = useState({ from: '', to: '' })
  const [visible, setVisible] = useState(PAGE_SIZE)

  // Any filter change starts again from the top of the list
  const change = (setter) => (value) => {
    setter(value)
    setVisible(PAGE_SIZE)
  }
  const setFilter = (name) => change((value) => setFilters((f) => ({ ...f, [name]: value })))
  const [amounts, setAmounts] = useState({ min: '', max: '' })
  const setDate = (name) => change((value) => setCustom((c) => ({ ...c, [name]: value })))

  const clear = () => {
    setFilters({ type: 'all', categoryId: '', accountId: '', search: '' })
    setPreset('')
    setAmounts({ min: '', max: '' })
  }

  const styles = new Map(categories.filter((c) => c.icon || c.color).map((c) => [c.id, c]))
  const range = getDateRange(preset, custom)
  const wrongOrder = range.from && range.to && range.from > range.to
  const matches = filterTransactions(transactions, { ...filters, ...range, ...amounts })
  const total = (type) => sumAmounts(matches.filter((t) => t.type === type).map((t) => t.amount))

  return (
    <section className="rounded-2xl p-4 sm:p-6 shadow-app border border-app-light bg-app-elevated">
      <div className="flex items-center justify-between gap-4 mb-4">
        <h2 className="text-base font-semibold text-app">Transactions</h2>
        <button
          type="button"
          onClick={() => saveCsv(matches, `transactions-${format(new Date(), 'yyyy-MM-dd')}`)}
          disabled={matches.length === 0}
          className="px-3 py-2 rounded-xl text-sm font-medium border border-app text-app hover:bg-app-muted transition-colors disabled:opacity-50"
        >
          Export CSV
        </button>
      </div>

      <div className="space-y-3 pb-4 border-b border-app-light">
        <input
          type="search"
          value={filters.search}
          onChange={(e) => setFilter('search')(e.target.value)}
          placeholder="Search notes, categories, amounts..."
          aria-label="Search transactions"
          className={`w-full ${inputClass}`}
        />
        <div className="flex flex-wrap gap-2">
          {['all', 'income', 'expense'].map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={filters.type === t}
              onClick={() => setFilter('type')(t)}
              className={`px-3 py-2 rounded-xl text-sm font-medium transition-colors ${filters.type === t ? 'text-white' : 'text-app-muted hover:bg-app-muted'}`}
              style={filters.type === t ? { backgroundColor: 'hsl(var(--color-primary))' } : {}}
            >
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
          <Dropdown
            value={filters.categoryId}
            onChange={setFilter('categoryId')}
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
            placeholder="All categories"
            className="flex-1 sm:flex-none min-w-[160px]"
          />
          {accounts.length > 1 && (
            <Dropdown
              value={filters.accountId}
              onChange={setFilter('accountId')}
              options={accounts.map((a) => ({ value: a.id, label: a.name }))}
              placeholder="All accounts"
              className="flex-1 sm:flex-none min-w-[160px]"
            />
          )}
          <Dropdown
            value={preset}
            onChange={change(setPreset)}
            options={[
              { value: 'week', label: 'Last 7 days' },
              { value: 'month', label: 'This month' },
              { value: 'quarter', label: 'Last 3 months' },
              { value: 'custom', label: 'Custom dates' },
            ]}
            placeholder="All time"
            className="flex-1 sm:flex-none min-w-[160px]"
          />
        </div>
        <div className="flex items-center gap-2 text-sm text-app-muted">
          {['min', 'max'].map((name) => (
            <input key={name} type="number" min="0" step="any" value={amounts[name]} onChange={(e) => change(setAmounts)({ ...amounts, [name]: e.target.value })} placeholder={name === 'min' ? 'Amount from' : 'Amount to'} aria-label={name === 'min' ? 'Smallest amount' : 'Largest amount'} className={`w-full sm:w-40 min-w-0 ${inputClass}`} />
          ))}
        </div>
        {preset === 'custom' && (
          <div className="flex flex-wrap gap-3">
            {['from', 'to'].map((name) => (
              <label key={name} className="flex-1 sm:flex-none text-sm text-app-muted">
                <span className="block mb-1">{name === 'from' ? 'From' : 'To'}</span>
                <input type="date" value={custom[name]} onChange={(e) => setDate(name)(e.target.value)} className={`w-full ${inputClass}`} />
              </label>
            ))}
          </div>
        )}
        {wrongOrder && (
          <p className="text-sm" role="alert" style={{ color: 'hsl(var(--color-error))' }}>The From date is after the To date.</p>
        )}
        <p className="text-sm text-app-muted" role="status">
          {matches.length} {matches.length === 1 ? 'transaction' : 'transactions'}
          {matches.length > 0 && ` · Income ${formatCurrency(total('income'))} · Expenses ${formatCurrency(total('expense'))}`}
        </p>
      </div>

      {matches.length === 0 ? (
        <div className="p-12 text-center text-app-muted">
          {transactions.length === 0 ? (
            <>
              <p className="font-medium text-app">No transactions yet</p>
              <p className="mt-1 text-sm">Add your first one with + Add Expense or Quick Add, such as "250 lunch".</p>
            </>
          ) : (
            <>
              <p>No transactions match these filters</p>
              <button type="button" onClick={clear} className="mt-2 text-sm font-medium text-app-primary hover:underline">Show all transactions</button>
            </>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-app-light">
          {matches.slice(0, visible).map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-2 sm:gap-4 py-3.5">
              {styles.has(t.categoryId) && <CategoryIcon category={styles.get(t.categoryId)} />}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-app truncate">{t.categoryName || 'Uncategorized'}</p>
                <p className="text-sm text-app-muted truncate">{[formatDate(t.date), t.currency && `${formatCurrency(t.accountAmount, t.currency)} at ${amountsHidden() ? '•••' : t.rate}`, t.receiptId && '📎', t.merchant, t.location, accounts.length > 1 && t.accountName, t.paymentMethod, t.note].filter(Boolean).join(' · ')}</p>
                {t.waiting && (
                  <p className="text-xs font-medium mt-0.5" style={{ color: `hsl(var(--color-${t.error ? 'error' : 'warning'}))` }}>
                    {t.error ? `Not saved: ${t.error}` : 'Waiting to be sent'}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => onEdit(t)} className="p-2 rounded-xl text-app-muted hover:text-app-primary hover:bg-app-primary-light transition-colors" title="Edit" aria-label="Edit">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                </button>
                <span className={`font-semibold min-w-[80px] text-right ${t.type === 'income' ? 'text-app-income' : 'text-app-expense'}`}>
                  {t.type === 'income' ? '+' : '-'}{formatCurrency(t.amount)}
                </span>
                <button onClick={() => onDelete(t)} className="p-2 rounded-xl text-app-muted hover:text-app-expense hover:bg-app-expense/10 transition-colors" title="Delete" aria-label="Delete">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {matches.length > visible && (
        <button
          type="button"
          onClick={() => setVisible((n) => n + PAGE_SIZE)}
          className="w-full mt-2 py-2.5 rounded-xl text-sm font-medium text-app-muted hover:bg-app-muted transition-colors"
        >
          Show more ({matches.length - visible} left)
        </button>
      )}
    </section>
  )
}
