import { Fragment, useState } from 'react'
import { useWide } from '../hooks/useWide'
import { useAuth } from '../context/AuthContext'
import { useTransactions } from '../hooks/useTransactions'
import { useCategories } from '../hooks/useCategories'
import { useAccounts } from '../hooks/useAccounts'
import { usePlanning } from '../hooks/usePlanning'
import { useBudgets } from '../hooks/useBudgets'
import { formatCurrency, getMonthlyReport } from '../utils/helpers'
import Layout from '../components/Layout'
import TransactionModal from '../components/TransactionModal'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import CategoryBreakdown from '../components/CategoryBreakdown'
import DueSoon from '../components/DueSoon'
import ProgressBar from '../components/ProgressBar'
import Reminders from '../components/Reminders'
import { getDashboard } from '../utils/preferences'
import IncomeExpenseChart from '../components/IncomeExpenseChart'
import MonthHero from '../components/MonthHero'
import QuickAdd from '../components/QuickAdd'
import SafeToSpend from '../components/SafeToSpend'
import Insights from '../components/Insights'
import UpcomingPayments from '../components/UpcomingPayments'
import Dropdown from '../components/Dropdown'
import { useList } from '../hooks/useList'
import { useRecurring } from '../hooks/useRecurring'
import TransactionList from '../components/TransactionList'
import { subMonths, format } from 'date-fns'
import { budgetLevel, getForecast } from '../utils/budgets'
import { sumAmounts } from '../utils/money'
import { colorsByName } from '../utils/categoryStyle'
import Skeleton from '../components/Skeleton'
import LoadError from '../components/LoadError'

// On a computer these go in the narrow column. The dark panel is above both.
const SIDE = ['safeToSpend', 'alerts', 'upcoming', 'budgets', 'goals']

export default function Dashboard() {
  const { user, switchProfile } = useAuth()
  const [profiles] = useList('profiles')
  const now = new Date()
  const { state } = useLocation()
  const navigate = useNavigate()
  const wide = useWide()
  const { transactions, loading, error, refetch, remove } = useTransactions(user?.id)
  const { categories, loading: categoriesLoading } = useCategories()
  const { budgets, alerts, loading: budgetsLoading, ready: budgetsReady, refetch: refetchBudgets } = useBudgets(user?.id, now.getFullYear(), now.getMonth() + 1)
  const { accounts, loading: accountsLoading, refetch: refetchAccounts } = useAccounts()
  const { goals, people } = usePlanning()
  const { recurring, loading: recurringLoading, ready: recurringReady } = useRecurring(user?.id)
  // Shown together, so that the sections don't push each other down as they arrive
  const opening = loading || categoriesLoading || budgetsLoading || accountsLoading || recurringLoading
  const [chosenType, setModalType] = useState(null)
  const modalType = chosenType ?? state?.add // from the + button in Layout
  const closeModal = () => {
    setModalType(null)
    if (state?.add) navigate('/', { replace: true, state: null })
  }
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
        await remove(transaction)
        refresh()
      } catch (err) {
        alert('Error deleting transaction: ' + err.message)
      }
    }
  }

  const cardClass = 'rounded-2xl p-6 shadow-app border border-app-light'
  const statCardClass = cardClass + ' bg-app-elevated'
  const sections = {
    quickAdd: (
      <QuickAdd transactions={transactions} categories={categories} onAdded={refresh} receipts={user?.local} />
    ),
    safeToSpend: budgetsReady && recurringReady && (
      <SafeToSpend budgets={budgets} transactions={transactions} recurring={recurring} />
    ),
    alerts: (
      <>
        <Reminders transactions={transactions} alerts={alerts} recurring={recurring} accounts={accounts} people={people} goals={goals} />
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
      </>
    ),
    totals: <MonthHero balance={balance} report={thisMonth} transactions={transactions} now={now} />,
    spending: thisMonth.totalExpense > 0 && (
      <section className={statCardClass}>
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="text-base font-semibold text-app">Spending This Month</h2>
          <Link to="/reports" className="text-sm font-medium text-app-primary hover:underline">See report</Link>
        </div>
        <CategoryBreakdown report={thisMonth} limit={5} colors={colorsByName(categories.filter((c) => c.type === 'expense'))} />
      </section>
    ),
    insights: (
      <Insights transactions={transactions} />
    ),
    upcoming: (
      <UpcomingPayments recurring={recurring} />
    ),
    budgets: budgets.length > 0 && (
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
    ),
    goals: goals.length > 0 && (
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
    ),
    chart: (
      <section className={statCardClass}>
        <IncomeExpenseChart title="Last 6 Months" data={last6Months} />
      </section>
    ),
    transactions: (
      <TransactionList
        transactions={transactions}
        categories={categories}
        accounts={accounts}
        onEdit={(t) => { setEditingTransaction(t); setModalType(null) }}
        onDelete={handleDelete}
      />
    ),
  }

  const shown = getDashboard().filter((d) => sections[d.id] && (!d.hidden || (state?.quickAdd && d.id === 'quickAdd'))).map((d) => d.id)
  const show = (ids) => ids.map((id) => <Fragment key={id}>{sections[id]}</Fragment>)
  const below = shown.filter((id) => id !== 'totals')

  return (
    <Layout>
      <div className="space-y-5 lg:space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-1 lg:flex-none items-center justify-between gap-4">
            <h1 className="text-2xl lg:text-3xl font-bold text-app">{format(now, 'EEEE, d MMMM')}</h1>
            {profiles.length > 1 && (
              <Dropdown
                value={user.profile}
                onChange={(id) => id && id !== user.profile && switchProfile(id).catch((err) => alert(err.message))}
                options={profiles.map((p) => ({ value: p.id, label: p.name }))}
                className="w-40"
              />
            )}
          </div>
          <div className="hidden lg:flex shrink-0 gap-2 whitespace-nowrap">
            {user?.local && <Link to="/receipts" className="px-4 py-2.5 rounded-xl font-medium border border-app text-app hover:bg-app-muted transition-colors">Receipts</Link>}
            <button
              onClick={() => setModalType('income')}
              className="px-4 py-2.5 rounded-xl font-medium border border-app text-app hover:bg-app-muted transition-colors"
            >
              + Add Income
            </button>
            <button
              onClick={() => setModalType('expense')}
              className="px-4 py-2.5 rounded-xl font-medium text-white transition-opacity hover:opacity-95 bg-app-primary"
            >
              + Add Expense
            </button>
          </div>
        </div>

        {opening ? (
          <Skeleton />
        ) : error && transactions.length === 0 ? (
          <LoadError error={error} onRetry={refetch} />
        ) : (
          <>
            {wide ? (
              <>
                {show(shown.filter((id) => id === 'totals'))}
                <div className="grid grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
                  <div className="space-y-6">{show(below.filter((id) => !SIDE.includes(id)))}</div>
                  <div className="space-y-6">{show(below.filter((id) => SIDE.includes(id)))}</div>
                </div>
              </>
            ) : show(shown)}
          </>
        )}
      </div>

      <TransactionModal isOpen={Boolean(modalType)} onClose={closeModal} type={modalType ?? 'expense'} onTypeChange={setModalType} onSuccess={refresh} />
      <TransactionModal isOpen={!!editingTransaction} onClose={() => setEditingTransaction(null)} type={editingTransaction?.type || 'expense'} transaction={editingTransaction} onSuccess={() => { setEditingTransaction(null); refresh() }} />
    </Layout>
  )
}
