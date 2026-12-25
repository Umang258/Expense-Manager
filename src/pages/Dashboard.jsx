import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useTransactions } from '../hooks/useTransactions'
import { useCategories } from '../hooks/useCategories'
import { useAccounts } from '../hooks/useAccounts'
import { useBudgets } from '../hooks/useBudgets'
import { formatCurrency, getMonthlyReport } from '../utils/helpers'
import Layout from '../components/Layout'
import TransactionModal from '../components/TransactionModal'
import { Link } from 'react-router-dom'
import CategoryBreakdown from '../components/CategoryBreakdown'
import QuickAdd from '../components/QuickAdd'
import SafeToSpend from '../components/SafeToSpend'
import Insights from '../components/Insights'
import UpcomingPayments from '../components/UpcomingPayments'
import { useRecurring } from '../hooks/useRecurring'
import TransactionList from '../components/TransactionList'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { subMonths, format } from 'date-fns'
import { sumAmounts } from '../utils/money'
import { tooltipProps } from '../utils/chart'
import { deleteTransaction } from '../services/outbox'
import LoadError from '../components/LoadError'

export default function Dashboard() {
  const { user } = useAuth()
  const now = new Date()
  const { transactions, loading, error, refetch } = useTransactions(user?.id)
  const { categories } = useCategories()
  const { budgets, alerts, ready: budgetsReady, refetch: refetchBudgets } = useBudgets(user?.id, now.getFullYear(), now.getMonth() + 1)
  const { accounts, refetch: refetchAccounts } = useAccounts()
  const { recurring, ready: recurringReady } = useRecurring(user?.id)
  const [modalType, setModalType] = useState(null)
  const [editingTransaction, setEditingTransaction] = useState(null)

  const thisMonth = getMonthlyReport(transactions, now.getFullYear(), now.getMonth() + 1)
  // Accounts also count opening balances and corrections. Online accounts don't have them.
  const balance = sumAmounts(
    user?.local ? accounts.map((a) => a.balance) : transactions.map((t) => (t.type === 'income' ? t.amount : -t.amount))
  )
  const refresh = () => {
    refetch()
    refetchBudgets()
    refetchAccounts()
  }
  const last6Months = Array.from({ length: 6 }, (_, i) => {
    const d = subMonths(now, 5 - i)
    const r = getMonthlyReport(transactions, d.getFullYear(), d.getMonth() + 1)
    return { name: format(d, 'MMM yy'), income: r.totalIncome, expense: r.totalExpense }
  })

  const handleDelete = async (transaction) => {
    if (window.confirm('Delete this transaction?')) {
      try {
        await deleteTransaction(transaction)
        refresh()
      } catch (err) {
        alert('Error deleting transaction: ' + err.message)
      }
    }
  }

  const cardClass = 'rounded-2xl p-6 shadow-app border border-app-light'
  const statCardClass = cardClass + ' bg-app-elevated'
  const primaryCardClass = cardClass + ' text-white'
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
        ) : error && transactions.length === 0 ? (
          <LoadError error={error} onRetry={refetch} />
        ) : (
          <>
            <QuickAdd transactions={transactions} categories={categories} onAdded={refresh} />
            {budgetsReady && recurringReady && (
              <SafeToSpend budgets={budgets} transactions={transactions} recurring={recurring} />
            )}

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

            {thisMonth.totalExpense > 0 && (
              <section className={statCardClass}>
                <div className="flex items-center justify-between gap-4 mb-4">
                  <h2 className="text-base font-semibold text-app">Spending This Month</h2>
                  <Link to="/reports" className="text-sm font-medium text-app-primary hover:underline">See report</Link>
                </div>
                <CategoryBreakdown report={thisMonth} limit={5} />
              </section>
            )}

            <Insights transactions={transactions} />
            <UpcomingPayments recurring={recurring} />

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
                    <Tooltip {...tooltipProps} />
                    <Bar dataKey="income" fill="hsl(var(--color-income))" name="Income" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expense" fill="hsl(var(--color-expense))" name="Expense" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <TransactionList
              transactions={transactions}
              categories={categories}
              accounts={accounts}
              onEdit={(t) => { setEditingTransaction(t); setModalType(null) }}
              onDelete={handleDelete}
            />
          </>
        )}
      </div>

      <TransactionModal isOpen={modalType === 'income'} onClose={() => setModalType(null)} type="income" onSuccess={refresh} />
      <TransactionModal isOpen={modalType === 'expense'} onClose={() => setModalType(null)} type="expense" onSuccess={refresh} />
      <TransactionModal isOpen={!!editingTransaction} onClose={() => setEditingTransaction(null)} type={editingTransaction?.type || 'expense'} transaction={editingTransaction} onSuccess={() => { setEditingTransaction(null); refresh() }} />
    </Layout>
  )
}
