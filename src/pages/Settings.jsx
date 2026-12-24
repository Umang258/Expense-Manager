import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useCategories } from '../hooks/useCategories'
import { useBudgets } from '../hooks/useBudgets'
import { api } from '../services/api'
import { formatCurrency } from '../utils/helpers'
import Layout from '../components/Layout'
import Dropdown from '../components/Dropdown'

export default function Settings() {
  const { user } = useAuth()
  const now = new Date()
  const { categories: expenseCategories, refetch: refetchExpense } = useCategories('expense')
  const { categories: incomeCategories, refetch: refetchIncome } = useCategories('income')
  const { budgets, refetch: refetchBudgets } = useBudgets(user?.id, now.getFullYear(), now.getMonth() + 1)
  const [newExpenseCat, setNewExpenseCat] = useState('')
  const [newIncomeCat, setNewIncomeCat] = useState('')
  const [loading, setLoading] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const [budgetCategory, setBudgetCategory] = useState('')
  const [budgetAmount, setBudgetAmount] = useState('')

  const handleAddExpenseCategory = async (e) => {
    e.preventDefault()
    const name = newExpenseCat.trim()
    if (!name) return
    setLoading(true)
    try {
      await api.categories.create(name, 'expense')
      setNewExpenseCat('')
      refetchExpense()
    } catch (err) {
      alert('Error adding category: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleAddIncomeCategory = async (e) => {
    e.preventDefault()
    const name = newIncomeCat.trim()
    if (!name) return
    setLoading(true)
    try {
      await api.categories.create(name, 'income')
      setNewIncomeCat('')
      refetchIncome()
    } catch (err) {
      alert('Error adding category: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleAddBudget = async (e) => {
    e.preventDefault()
    const catId = budgetCategory
    const amount = parseFloat(budgetAmount)
    if (!catId || !amount || amount <= 0) return
    const cat = expenseCategories.find((c) => c.id === catId)
    if (!cat) return
    setLoading(true)
    try {
      await api.budgets.create({
        categoryId: catId,
        categoryName: cat.name,
        amount,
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
        <h1 className="text-2xl font-semibold text-app">Settings</h1>

        <section className="bg-app-elevated rounded-2xl border border-app shadow-app overflow-hidden">
          <div className="px-6 py-4 border-b border-app-light">
            <h2 className="text-base font-semibold text-app">Account</h2>
            <p className="text-sm text-app-muted mt-0.5">Your profile information</p>
          </div>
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
        </section>

        <section className="bg-app-elevated rounded-2xl border border-app shadow-app overflow-hidden">
          <div className="px-6 py-4 border-b border-app-light">
            <h2 className="text-base font-semibold text-app">Budget Limits</h2>
            <p className="text-sm text-app-muted mt-0.5">Set monthly spending limits per category (current month)</p>
          </div>
          <div className="p-6 space-y-4">
            {budgets.length > 0 && (
              <div className="space-y-2 mb-4">
                {budgets.map((b) => (
                  <div key={b.id} className="flex items-center justify-between py-2 px-3 rounded-xl bg-app-muted/50">
                    <span className="font-medium text-app">{b.categoryName}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-app-muted text-sm">{formatCurrency(b.amount)}/mo</span>
                      <button
                        onClick={() => handleRemoveBudget(b.id)}
                        className="p-1.5 rounded-lg text-app-muted hover:text-app-expense hover:bg-app-expense/10"
                        title="Remove budget"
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
                options={expenseCategories.map((c) => ({ value: c.id, label: c.name }))}
                placeholder="Select category"
                className="flex-1 min-w-[140px]"
              />
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={budgetAmount}
                onChange={(e) => setBudgetAmount(e.target.value)}
                placeholder="Amount"
                className="w-28 px-4 py-2.5 rounded-xl border border-app bg-app-muted/50 text-app placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.2)]"
              />
              <button
                type="submit"
                disabled={loading || !budgetCategory || !budgetAmount || parseFloat(budgetAmount) <= 0}
                className="px-4 py-2.5 rounded-xl text-white font-medium disabled:opacity-50 transition-opacity"
                style={{ backgroundColor: 'hsl(var(--color-primary))' }}
              >
                Add Budget
              </button>
            </form>
          </div>
        </section>

        <section className="bg-app-elevated rounded-2xl border border-app shadow-app overflow-hidden">
          <div className="px-6 py-4 border-b border-app-light">
            <h2 className="text-base font-semibold text-app">Expense Categories</h2>
            <p className="text-sm text-app-muted mt-0.5">Manage categories for expenses</p>
          </div>
          <div className="p-6">
            <div className="flex flex-wrap gap-2 mb-4">
              {expenseCategories.map((c) => (
                <span
                  key={c.id}
                  className="px-3 py-1.5 rounded-full bg-app-expense text-app-expense text-sm font-medium"
                >
                  {c.name}
                </span>
              ))}
              {expenseCategories.length === 0 && (
                <span className="text-app-subtle text-sm">No categories yet. Load defaults or create your own.</span>
              )}
            </div>
            <form onSubmit={handleAddExpenseCategory} className="flex gap-2">
              <input
                type="text"
                value={newExpenseCat}
                onChange={(e) => setNewExpenseCat(e.target.value)}
                placeholder="New expense category"
                className="flex-1 px-4 py-2.5 rounded-xl border border-app bg-app-muted/50 text-app placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.2)] focus:border-[hsl(var(--color-primary))]"
              />
              <button
                type="submit"
                disabled={loading || !newExpenseCat.trim()}
                className="px-4 py-2.5 rounded-xl bg-app-primary text-white font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                Add
              </button>
            </form>
          </div>
        </section>

        <section className="bg-app-elevated rounded-2xl border border-app shadow-app overflow-hidden">
          <div className="px-6 py-4 border-b border-app-light">
            <h2 className="text-base font-semibold text-app">Income Categories</h2>
            <p className="text-sm text-app-muted mt-0.5">Manage categories for income</p>
          </div>
          <div className="p-6">
            <div className="flex flex-wrap gap-2 mb-4">
              {incomeCategories.map((c) => (
                <span
                  key={c.id}
                  className="px-3 py-1.5 rounded-full bg-app-income text-app-income text-sm font-medium"
                >
                  {c.name}
                </span>
              ))}
              {incomeCategories.length === 0 && (
                <span className="text-app-subtle text-sm">No categories yet. Load defaults or create your own.</span>
              )}
            </div>
            <form onSubmit={handleAddIncomeCategory} className="flex gap-2">
              <input
                type="text"
                value={newIncomeCat}
                onChange={(e) => setNewIncomeCat(e.target.value)}
                placeholder="New income category"
                className="flex-1 px-4 py-2.5 rounded-xl border border-app bg-app-muted/50 text-app placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.2)] focus:border-[hsl(var(--color-primary))]"
              />
              <button
                type="submit"
                disabled={loading || !newIncomeCat.trim()}
                className="px-4 py-2.5 rounded-xl text-white font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
                style={{ backgroundColor: 'hsl(var(--color-primary))' }}
              >
                Add
              </button>
            </form>
          </div>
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
