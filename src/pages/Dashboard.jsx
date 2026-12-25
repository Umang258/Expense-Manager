import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useTransactions } from '../hooks/useTransactions'
import { useCategories } from '../hooks/useCategories'
import { useAccounts } from '../hooks/useAccounts'
import { usePlanning } from '../hooks/usePlanning'
import { useBudgets } from '../hooks/useBudgets'
import { formatCurrency, getMonthlyReport } from '../utils/helpers'
import Layout from '../components/Layout'
import TransactionModal from '../components/TransactionModal'
import { Link } from 'react-router-dom'
import CategoryBreakdown from '../components/CategoryBreakdown'
import DueSoon from '../components/DueSoon'
import ProgressBar from '../components/ProgressBar'
import QuickAdd from '../components/QuickAdd'
import SafeToSpend from '../components/SafeToSpend'
import Insights from '../components/Insights'
import UpcomingPayments from '../components/UpcomingPayments'
import Dropdown from '../components/Dropdown'
import { useList } from '../hooks/useList'
import { useRecurring } from '../hooks/useRecurring'
import TransactionList from '../components/TransactionList'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { subMonths, format } from 'date-fns'
import { budgetLevel, getForecast } from '../utils/budgets'
import { sumAmounts } from '../utils/money'
import { colorsByName } from '../utils/categoryStyle'
import { tooltipProps } from '../utils/chart'
import { deleteTransaction } from '../services/outbox'
import LoadError from '../components/LoadError'

export default function Dashboard() {
  const { user, switchProfile } = useAuth()
  const [profiles] = useList('profiles')
  const now = new Date()
  const { transactions, loading, error, refetch } = useTransactions(user?.id)
  const { categories } = useCategories()
  const { budgets, alerts, ready: budgetsReady, refetch: refetchBudgets } = useBudgets(user?.id, now.getFullYear(), now.getMonth() + 1)
  const { accounts, refetch: refetchAccounts } = useAccounts()
  const { goals, people } = usePlanning()
  const { recurring, ready: recurringReady } = useRecurring(user?.id)
  const [modalType, setModalType] = useState(null)
  const [editingTransaction, setEditingTransaction] = useState(null)

  const thisMonth = getMonthlyReport(transactions, now.getFullYear(), now.getMonth() + 1)
  // Accounts also count opening balances and corrections. Online accounts don't have them.
  const balance = sumAmounts(
    user?.local ? accounts.map((a) => a.mainBalance) : transactions.map((t) => (t.type === 'income' ? t.amount : -t.amount))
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
          <div className="flex items-center justify-between gap-4">
            <h1 className="text-2xl font-semibold text-app">Dashboard</h1>
            {profiles.length > 1 && (
              <Dropdown
                value={user.profile}
                onChange={(id) => id && id !== user.profile && switchProfile(id).catch((err) => alert(err.message))}
                options={profiles.map((p) => ({ value: p.id, label: p.name }))}
                className="w-40"
              />
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {user?.local && <Link to="/receipts" className="px-4 py-2.5 rounded-xl font-medium border border-app text-app hover:bg-app-muted transition-colors">Receipts</Link>}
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

            <DueSoon accounts={accounts} people={people} />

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
                        : `${alerts.map((a) => `${a.categoryName} (${Math.floor(a.percentUsed)}%)`).join(', ')} used`}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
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
              <div className={statCardClass}>
                <p className="text-app-muted text-sm font-medium">Saved This Month</p>
                <p className={`mt-1 text-2xl font-bold ${thisMonth.netSavings < 0 ? 'text-app-expense' : 'text-app'}`}>{formatCurrency(thisMonth.netSavings)}</p>
              </div>
            </div>

            {thisMonth.totalExpense > 0 && (
              <section className={statCardClass}>
                <div className="flex items-center justify-between gap-4 mb-4">
                  <h2 className="text-base font-semibold text-app">Spending This Month</h2>
                  <Link to="/reports" className="text-sm font-medium text-app-primary hover:underline">See report</Link>
                </div>
                <CategoryBreakdown report={thisMonth} limit={5} colors={colorsByName(categories.filter((c) => c.type === 'expense'))} />
              </section>
            )}

            <Insights transactions={transactions} />
            <UpcomingPayments recurring={recurring} />

            {budgets.length > 0 && (
              <section className={statCardClass}>
                <h2 className="text-base font-semibold text-app mb-4">Budget Progress</h2>
                <div className="space-y-4">
                  {budgets.map((b) => {
                    const level = budgetLevel(b.percentUsed)
                    const forecast = getForecast({ budget: b, transactions, recurring })
                    return (
                      <div key={b.id} className="space-y-2">
                        <div className="flex justify-between gap-3 text-sm">
                          <span className="font-medium text-app">{b.categoryName}{b.period === 'year' && ' (year)'}</span>
                          <span className={b.percentUsed >= 90 ? 'text-app-expense font-semibold' : 'text-app-muted'}>
                            {formatCurrency(b.spent)} / {formatCurrency(b.amount)}
                          </span>
                        </div>
                        <ProgressBar percent={b.percentUsed} color={level.color} label={b.categoryName} />
                        <p className="text-xs text-app-muted">
                          {[
                            level.label,
                            b.spent <= b.amount ? `${formatCurrency(b.remaining)} left` : `${formatCurrency(sumAmounts([b.spent, -b.amount]))} over`,
                            forecast !== null && `about ${formatCurrency(forecast)} by the end of the ${b.period === 'year' ? 'year' : 'month'}`,
                          ].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    )
                  })}
                </div>
              </section>
            )}

            {goals.length > 0 && (
              <section className={statCardClass}>
                <div className="flex items-center justify-between gap-4 mb-4">
                  <h2 className="text-base font-semibold text-app">Savings Goals</h2>
                  <Link to="/planning" className="text-sm font-medium text-app-primary hover:underline">See all</Link>
                </div>
                <ul className="space-y-4">
                  {goals.slice(0, 3).map((g) => (
                    <li key={g.id} className="space-y-2">
                      <div className="flex justify-between gap-3 text-sm">
                        <span className="font-medium text-app truncate">{g.name}</span>
                        <span className="text-app-muted">{g.percent}% of {formatCurrency(g.target)}</span>
                      </div>
                      <ProgressBar percent={g.percent} color={g.percent === 100 ? 'income' : 'primary'} label={g.name} />
                    </li>
                  ))}
                </ul>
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
