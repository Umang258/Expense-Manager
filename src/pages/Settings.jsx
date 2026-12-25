import { lazy, Suspense, useState } from 'react'
import { isNative } from '../services/platform'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useCategories } from '../hooks/useCategories'
import { useBudgets } from '../hooks/useBudgets'
import { api } from '../services/api'
import { formatCurrency } from '../utils/helpers'
import { amountStep } from '../utils/currencies'
import MoneySettings from '../components/MoneySettings'
import Layout from '../components/Layout'
import Dropdown from '../components/Dropdown'
import AppSettings from '../components/AppSettings'
import DataSettings from '../components/DataSettings'
import ReminderPreferences from '../components/ReminderPreferences'
import PlacesManager from '../components/PlacesManager'
import ProfileManager from '../components/ProfileManager'
import ReminderSettings from '../components/ReminderSettings'
import RecurringManager from '../components/RecurringManager'
import CategoryManager from '../components/CategoryManager'

const OVERALL = 'overall'
const WidgetSettings = isNative ? lazy(() => import('../native/WidgetSettings')) : null

export default function Settings() {
  const { user, logout } = useAuth()
  const now = new Date()
  const { categories: expenseCategories, refetch: refetchExpense } = useCategories('expense')
  const { categories: incomeCategories, refetch: refetchIncome } = useCategories('income')
  const { budgets, refetch: refetchBudgets } = useBudgets(user?.id, now.getFullYear(), now.getMonth() + 1)
  const [loading, setLoading] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const [budgetCategory, setBudgetCategory] = useState('')
  const [budgetAmount, setBudgetAmount] = useState('')
  const [budgetPeriod, setBudgetPeriod] = useState('month')

  const handleAddBudget = async (e) => {
    e.preventDefault()
    const catId = budgetCategory
    const amount = parseFloat(budgetAmount)
    if (!catId || !amount || amount <= 0) return
    const cat = expenseCategories.find((c) => c.id === catId)
    if (!cat && catId !== OVERALL) return
    setLoading(true)
    try {
      await api.budgets.create({
        categoryId: cat ? cat.id : null,
        categoryName: cat?.name,
        amount,
        period: budgetPeriod,
        year: now.getFullYear(),
        month: now.getMonth() + 1,
      })
      setBudgetCategory('')
      setBudgetAmount('')
      refetchBudgets()
    } catch (err) {
      alert('Error saving budget: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleRemoveBudget = async (id) => {
    if (!window.confirm('Remove this budget?')) return
    try {
      await api.budgets.delete(id)
      refetchBudgets()
    } catch (err) {
      alert(err.message)
    }
  }

  const handleSeedCategories = async () => {
    setSeeding(true)
    try {
      const { added } = await api.seed.run()
      refetchExpense()
      refetchIncome()
      alert(added > 0 ? `Added ${added} default categories.` : 'All default categories already exist.')
    } catch (err) {
      alert('Error seeding categories: ' + err.message)
    } finally {
      setSeeding(false)
    }
  }

  return (
    <Layout>
      <div className="space-y-8">
        <h1 className="text-2xl lg:text-3xl font-bold text-app">Settings</h1>

        {user?.local ? (
          <Link to="/privacy" className="block bg-app-elevated rounded-2xl border border-app shadow-app px-6 py-4 hover:bg-app-muted transition-colors">
            <span className="block text-base font-semibold text-app">Privacy, Data & Backup</span>
            <span className="block text-sm text-app-muted mt-0.5">Backups, restoring, importing, and the lock</span>
          </Link>
        ) : (
          <DataSettings />
        )}

        {user?.local && <ProfileManager />}

        {user?.local && <MoneySettings key={user.id} />}

        {!isNative && <section className="bg-app-elevated rounded-2xl border border-app shadow-app overflow-hidden">
          <div className="px-6 py-4 border-b border-app-light">
            <h2 className="text-base font-semibold text-app">Account</h2>
            <p className="text-sm text-app-muted mt-0.5">Your profile information</p>
          </div>
          {user?.local ? (
            <div className="p-6 space-y-4 text-sm text-app">
              <p>You're using the app without an account.</p>
              <button type="button" onClick={logout} className="px-4 py-2.5 rounded-xl font-medium border border-app hover:bg-app-muted transition-colors">
                Sign in to an online account
              </button>
              <p className="text-app-muted">Your records on this device are kept. To come back to them, choose Use without an account.</p>
            </div>
          ) : (
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-app-muted">Email</label>
                <p className="mt-1 text-app">{user?.email}</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-app-muted">Name</label>
                <p className="mt-1 text-app">{user?.name || user?.email?.split('@')[0]}</p>
              </div>
            </div>
          )}
        </section>}

        <RecurringManager userId={user?.id} onChanged={refetchBudgets} />

        <AppSettings local={user?.local} />

        {WidgetSettings && <Suspense><WidgetSettings /></Suspense>}

        <ReminderPreferences local={user?.local} />

        {/* Reminder emails are sent by the server, so they need an online account */}
        {!user?.local && <ReminderSettings email={user?.email} />}

        <section className="bg-app-elevated rounded-2xl border border-app shadow-app">
          <div className="px-6 py-4 border-b border-app-light">
            <h2 className="text-base font-semibold text-app">Budget Limits</h2>
            <p className="text-sm text-app-muted mt-0.5">Spending limits. They repeat until you change or remove them.</p>
          </div>
          <div className="p-6 space-y-4">
            {budgets.length > 0 && (
              <div className="space-y-2 mb-4">
                {budgets.map((b) => (
                  <div key={b.id} className="flex items-center justify-between py-2 px-3 rounded-xl bg-app-muted/50">
                    <span className="font-medium text-app">{b.categoryName}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-app-muted text-sm">{formatCurrency(b.amount)}/{b.period === 'year' ? 'year' : 'mo'}</span>
                      <button
                        onClick={() => handleRemoveBudget(b.id)}
                        className="p-1.5 rounded-lg text-app-muted hover:text-app-expense hover:bg-app-expense/10"
                        title="Remove budget"
                        aria-label={`Remove budget for ${b.categoryName}`}
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <form onSubmit={handleAddBudget} className="flex gap-2 flex-wrap">
              <Dropdown
                value={budgetCategory}
                onChange={(val) => setBudgetCategory(val)}
                options={[
                  { value: OVERALL, label: 'Total spending (all categories)' },
                  ...expenseCategories.map((c) => ({ value: c.id, label: c.name })),
                ]}
                placeholder="Select category"
                className="flex-1 min-w-[140px]"
              />
              {user?.local && (
                <Dropdown
                  value={budgetPeriod}
                  onChange={(v) => v && setBudgetPeriod(v)}
                  options={[{ value: 'month', label: 'Every month' }, { value: 'year', label: 'Every year' }]}
                  className="min-w-[150px]"
                />
              )}
              <input
                type="number"
                step={amountStep()}
                min={amountStep()}
                value={budgetAmount}
                onChange={(e) => setBudgetAmount(e.target.value)}
                placeholder="Amount"
                aria-label="Budget amount"
                className="w-28 px-4 py-2.5 rounded-xl border border-app bg-app-muted/50 text-app placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.2)]"
              />
              <button
                type="submit"
                disabled={loading || !budgetCategory || !budgetAmount || parseFloat(budgetAmount) <= 0}
                className="px-4 py-2.5 rounded-xl text-white font-medium disabled:opacity-50 transition-opacity"
                style={{ backgroundColor: 'hsl(var(--color-primary))' }}
              >
                Save Budget
              </button>
            </form>
          </div>
        </section>

        {user?.local && <PlacesManager categories={expenseCategories} />}

        <section className="bg-app-elevated rounded-2xl border border-app shadow-app overflow-hidden">
          <div className="px-6 py-4 border-b border-app-light">
            <h2 className="text-base font-semibold text-app">Expense Categories</h2>
            <p className="text-sm text-app-muted mt-0.5">Manage categories for expenses</p>
          </div>
          <CategoryManager type="expense" categories={expenseCategories} onChanged={() => { refetchExpense(); refetchBudgets() }} />
        </section>

        <section className="bg-app-elevated rounded-2xl border border-app shadow-app overflow-hidden">
          <div className="px-6 py-4 border-b border-app-light">
            <h2 className="text-base font-semibold text-app">Income Categories</h2>
            <p className="text-sm text-app-muted mt-0.5">Manage categories for income</p>
          </div>
          <CategoryManager type="income" categories={incomeCategories} onChanged={refetchIncome} />
        </section>

        <section className="bg-app-elevated rounded-2xl border border-app shadow-app overflow-hidden">
          <div className="px-6 py-4 border-b border-app-light">
            <h2 className="text-base font-semibold text-app">First-time Setup</h2>
            <p className="text-sm text-app-muted mt-0.5">Seed default expense and income categories</p>
          </div>
          <div className="p-6">
            <button
              onClick={handleSeedCategories}
              disabled={seeding}
              className="px-5 py-2.5 rounded-xl font-medium text-white bg-app-dark hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {seeding ? 'Seeding...' : 'Load Default Categories'}
            </button>
          </div>
        </section>
      </div>
    </Layout>
  )
}
