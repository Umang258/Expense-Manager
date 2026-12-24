import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useTransactions } from '../hooks/useTransactions'
import { useCategories } from '../hooks/useCategories'
import { useBudgets } from '../hooks/useBudgets'
import { formatCurrency, formatDate, getMonthlyReport } from '../utils/helpers'
import Layout from '../components/Layout'
import TransactionModal from '../components/TransactionModal'
import Dropdown from '../components/Dropdown'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { subMonths, format, startOfMonth, endOfMonth, isWithinInterval } from 'date-fns'
import { parseISO } from 'date-fns'
import { api } from '../services/api'

export default function Dashboard() {
  const { user } = useAuth()
  const now = new Date()
  const { transactions, loading, refetch } = useTransactions(user?.id)
  const { categories } = useCategories()
  const { budgets, alerts, refetch: refetchBudgets } = useBudgets(user?.id, now.getFullYear(), now.getMonth() + 1)
  const [modalType, setModalType] = useState(null)
  const [editingTransaction, setEditingTransaction] = useState(null)
  const [filterType, setFilterType] = useState('all')
  const [dateRange, setDateRange] = useState('month')
  const [filterCategory, setFilterCategory] = useState('')

  const thisMonth = getMonthlyReport(transactions, now.getFullYear(), now.getMonth() + 1)
  const balance = transactions.reduce((sum, t) => sum + (t.type === 'income' ? 1 : -1) * (Number(t.amount) || 0), 0)
  const last6Months = Array.from({ length: 6 }, (_, i) => {
    const d = subMonths(now, 5 - i)
    const r = getMonthlyReport(transactions, d.getFullYear(), d.getMonth() + 1)
    return { name: format(d, 'MMM yy'), income: r.totalIncome, expense: r.totalExpense }
  })

  const rangeMap = {
    week: { start: subMonths(now, 0), days: 7 },
    month: { start: startOfMonth(now), end: endOfMonth(now) },
    quarter: { start: startOfMonth(subMonths(now, 2)), end: endOfMonth(now) },
  }
  const inRange = (t) => {
    const d = typeof t.date === 'string' ? parseISO(t.date) : (t.date?.toDate?.() ?? new Date(t.date))
    const r = rangeMap[dateRange]
    if (!r) return true
    if (r.days) return d >= new Date(now.getTime() - r.days * 24 * 60 * 60 * 1000)
    return isWithinInterval(d, { start: r.start, end: r.end })
  }
  const recent = transactions
    .filter((t) => (filterType === 'all' ? true : t.type === filterType))
    .filter((t) => !filterCategory || t.categoryId === filterCategory)
    .filter(inRange)
    .slice(0, 20)

  const handleDelete = async (id) => {
    if (window.confirm('Delete this transaction?')) {
      try {
        await api.transactions.delete(id)
        refetch()
        refetchBudgets()
      } catch (err) {
        alert('Error deleting transaction: ' + err.message)
      }
    }
  }

  const cardClass = 'rounded-2xl p-6 shadow-app border border-app-light'
  const statCardClass = cardClass + ' bg-app-elevated'
  const primaryCardClass = cardClass + ' text-white'
  const filterBtn = (t) =>
    `px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
      filterType === t ? 'text-white' : 'text-app-muted hover:bg-app-muted'
    }`
  return (
    <Layout>
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <h1 className="text-2xl font-semibold text-app">Dashboard</h1>
          <div className="flex gap-2">
            <button
              onClick={() => setModalType('income')}
              className="px-4 py-2.5 rounded-xl font-medium text-white shadow-app transition-opacity hover:opacity-95"
              style={{ backgroundColor: 'hsl(var(--color-income))' }}
            >
              + Add Income
            </button>
            <button
              onClick={() => setModalType('expense')}
              className="px-4 py-2.5 rounded-xl font-medium text-white shadow-app transition-opacity hover:opacity-95"
              style={{ backgroundColor: 'hsl(var(--color-expense))' }}
            >
              + Add Expense
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <div className="w-10 h-10 border-2 border-[hsl(var(--color-primary))] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <>
            {alerts.length > 0 && (
              <div
                className="rounded-2xl border overflow-hidden"
                style={{
                  borderColor: alerts.some((a) => a.type === 'exceeded') ? 'hsl(var(--color-expense) / 0.4)' : 'hsl(var(--color-warning) / 0.4)',
                  backgroundColor: alerts.some((a) => a.type === 'exceeded') ? 'hsl(var(--color-expense-bg))' : 'hsl(var(--color-warning-bg))',
                }}
              >
                <div className="px-4 py-3 flex items-center gap-2">
                  <svg
                    className="w-5 h-5 shrink-0"
                    style={{ color: alerts.some((a) => a.type === 'exceeded') ? 'hsl(var(--color-expense))' : 'hsl(var(--color-warning))' }}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <div className="flex-1">
                    <p
                      className="font-medium"
                      style={{ color: alerts.some((a) => a.type === 'exceeded') ? 'hsl(var(--color-expense))' : 'hsl(var(--color-warning))' }}
                    >
                      {alerts.some((a) => a.type === 'exceeded') ? 'Budget Exceeded' : 'Approaching Budget Limit'}
                    </p>
                    <p className="text-sm mt-0.5 text-app">
                      {alerts.some((a) => a.type === 'exceeded')
                        ? `${alerts.filter((a) => a.type === 'exceeded').map((a) => a.categoryName).join(', ')} exceeded`
                        : `${alerts.map((a) => a.categoryName).join(', ')} at 80%+`}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div className={primaryCardClass} style={{ background: 'linear-gradient(135deg, hsl(var(--color-primary)) 0%, hsl(var(--color-secondary)) 100%)' }}>
                <p className="text-white/90 text-sm font-medium">Current Balance</p>
                <p className="mt-1 text-2xl font-bold">{formatCurrency(balance)}</p>
              </div>
              <div className={statCardClass}>
                <p className="text-app-muted text-sm font-medium">Income This Month</p>
                <p className="mt-1 text-2xl font-bold text-app-income">{formatCurrency(thisMonth.totalIncome)}</p>
              </div>
              <div className={statCardClass}>
                <p className="text-app-muted text-sm font-medium">Expenses This Month</p>
                <p className="mt-1 text-2xl font-bold text-app-expense">{formatCurrency(thisMonth.totalExpense)}</p>
              </div>
            </div>

            {budgets.length > 0 && (
              <section className={statCardClass}>
                <h2 className="text-base font-semibold text-app mb-4">Budget Progress</h2>
                <div className="space-y-4">
                  {budgets.map((b) => (
                    <div key={b.id} className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="font-medium text-app">{b.categoryName}</span>
                        <span className={b.percentUsed >= 100 ? 'text-app-expense font-semibold' : b.percentUsed >= 80 ? 'font-medium' : 'text-app-muted'}>
                          {formatCurrency(b.spent)} / {formatCurrency(b.amount)}
                        </span>
                      </div>
                      <div className="h-2 bg-app-muted rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(b.percentUsed, 100)}%`,
                            backgroundColor: b.percentUsed >= 100 ? 'hsl(var(--color-expense))' : b.percentUsed >= 80 ? 'hsl(var(--color-warning))' : 'hsl(var(--color-primary))',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className={statCardClass}>
              <h2 className="text-base font-semibold text-app mb-4">Last 6 Months</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={last6Months}>
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} stroke="hsl(var(--color-text-subtle))" />
                    <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => formatCurrency(v)} stroke="hsl(var(--color-text-subtle))" />
                    <Tooltip formatter={(v) => formatCurrency(v)} contentStyle={{ borderRadius: '12px', border: '1px solid hsl(var(--color-border))' }} />
                    <Bar dataKey="income" fill="hsl(var(--color-income))" name="Income" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expense" fill="hsl(var(--color-expense))" name="Expense" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className={statCardClass}>
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-4 p-4 border-b border-app-light">
                <h2 className="text-base font-semibold text-app">Recent Transactions</h2>
                <div className="flex flex-wrap gap-2">
                  {['all', 'income', 'expense'].map((t) => (
                    <button key={t} onClick={() => setFilterType(t)} className={filterBtn(t)} style={filterType === t ? { backgroundColor: 'hsl(var(--color-primary))' } : {}}>
                      {t.charAt(0).toUpperCase() + t.slice(1)}
                    </button>
                  ))}
                  <Dropdown
                    value={filterCategory}
                    onChange={(val) => setFilterCategory(val)}
                    options={categories.map((c) => ({ value: c.id, label: c.name }))}
                    placeholder="All categories"
                    className="w-auto min-w-[140px]"
                  />
                  <Dropdown
                    value={dateRange}
                    onChange={(val) => setDateRange(val)}
                    options={[
                      { value: 'week', label: 'Last 7 days' },
                      { value: 'month', label: 'This month' },
                      { value: 'quarter', label: 'Last 3 months' },
                    ]}
                    placeholder="Date range"
                    className="w-auto min-w-[140px]"
                  />
                </div>
              </div>
              <div className="divide-y divide-app-light">
                {recent.length === 0 ? (
                  <div className="p-12 text-center text-app-muted">No transactions yet</div>
                ) : (
                  recent.map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-4 px-4 py-3.5 hover:bg-app-muted/50 transition-colors">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-app truncate">{t.categoryName || 'Uncategorized'}</p>
                        <p className="text-sm text-app-muted truncate">{t.note || formatDate(t.date)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button onClick={() => { setEditingTransaction(t); setModalType(null) }} className="p-2 rounded-xl text-app-muted hover:text-app-primary hover:bg-app-primary-light transition-colors" title="Edit">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                        </button>
                        <span className={`font-semibold min-w-[80px] text-right ${t.type === 'income' ? 'text-app-income' : 'text-app-expense'}`}>
                          {t.type === 'income' ? '+' : '-'}{formatCurrency(t.amount)}
                        </span>
                        <button onClick={() => handleDelete(t.id)} className="p-2 rounded-xl text-app-muted hover:text-app-expense hover:bg-app-expense/10 transition-colors" title="Delete">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </>
        )}
      </div>

      <TransactionModal isOpen={modalType === 'income'} onClose={() => setModalType(null)} type="income" onSuccess={() => { refetch(); refetchBudgets() }} />
      <TransactionModal isOpen={modalType === 'expense'} onClose={() => setModalType(null)} type="expense" onSuccess={() => { refetch(); refetchBudgets() }} />
      <TransactionModal isOpen={!!editingTransaction} onClose={() => setEditingTransaction(null)} type={editingTransaction?.type || 'expense'} transaction={editingTransaction} onSuccess={() => { setEditingTransaction(null); refetch(); refetchBudgets() }} />
    </Layout>
  )
}
