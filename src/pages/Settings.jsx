import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useCategories } from '../hooks/useCategories'
import { api } from '../services/api'
import Layout from '../components/Layout'

export default function Settings() {
  const { user } = useAuth()
  const { categories: expenseCategories, refetch: refetchExpense } = useCategories('expense')
  const { categories: incomeCategories, refetch: refetchIncome } = useCategories('income')
  const [newExpenseCat, setNewExpenseCat] = useState('')
  const [newIncomeCat, setNewIncomeCat] = useState('')
  const [loading, setLoading] = useState(false)
  const [seeding, setSeeding] = useState(false)

  const handleAddExpenseCategory = async (e) => {
    e.preventDefault()
    const name = newExpenseCat.trim()
    if (!name) return
    setLoading(true)
    try {
      await api.categories.create(name, 'expense')
      setNewExpenseCat('')
      refetchExpense()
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
    } finally {
      setLoading(false)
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
