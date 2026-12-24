import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useTransactions } from '../hooks/useTransactions'
import { filterByMonth, formatCurrency, getMonthlyReport } from '../utils/helpers'
import { downloadCsv } from '../utils/transactions'
import PrintReport from '../components/PrintReport'
import Layout from '../components/Layout'
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis } from 'recharts'
import { format, subMonths, addMonths } from 'date-fns'

const CHART_COLORS = ['hsl(var(--color-primary))', 'hsl(var(--color-secondary))', '#f59e0b', 'hsl(var(--color-expense))', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16']

export default function Reports() {
  const { user } = useAuth()
  const { transactions, loading } = useTransactions(user?.id)
  const [viewDate, setViewDate] = useState(new Date())
  const year = viewDate.getFullYear()
  const month = viewDate.getMonth() + 1

  const report = getMonthlyReport(transactions, year, month)
  const monthTransactions = filterByMonth(transactions, year, month)
  const fileName = `expense-report-${format(viewDate, 'yyyy-MM')}`

  const savePdf = () => {
    // Browsers suggest the page title as the PDF's file name
    const title = document.title
    window.addEventListener('afterprint', () => (document.title = title), { once: true })
    document.title = fileName
    window.print()
  }

  const categoryData = Object.entries(report.categoryTotals).map(([name, amount], i) => ({
    name,
    value: amount,
    color: CHART_COLORS[i % CHART_COLORS.length],
  }))

  const last6Months = Array.from({ length: 6 }, (_, i) => {
    const d = subMonths(viewDate, 5 - i)
    const r = getMonthlyReport(transactions, d.getFullYear(), d.getMonth() + 1)
    return { name: format(d, 'MMM yy'), income: r.totalIncome, expense: r.totalExpense, savings: r.netSavings }
  })

  const cardClass = 'bg-app-elevated rounded-2xl border border-app-light shadow-app overflow-hidden'
  const summaryCardClass = cardClass + ' p-6'

  return (
    <Layout>
      <PrintReport date={viewDate} email={user?.email} report={report} transactions={monthTransactions} />
      <div className="space-y-8 print:hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <h1 className="text-2xl font-semibold text-app">Monthly Reports</h1>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setViewDate(subMonths(viewDate, 1))}
              className="p-2.5 rounded-xl border border-app hover:bg-app-muted transition-colors text-app"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
            </button>
            <span className="px-4 py-2 font-medium text-app min-w-[140px] text-center">{format(viewDate, 'MMMM yyyy')}</span>
            <button
              onClick={() => setViewDate(addMonths(viewDate, 1))}
              disabled={viewDate >= new Date()}
              className="p-2.5 rounded-xl border border-app hover:bg-app-muted transition-colors text-app disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <div className="w-10 h-10 border-2 border-[hsl(var(--color-primary))] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <>
            <div className="flex gap-2">
              <button type="button" onClick={savePdf} disabled={monthTransactions.length === 0} className="px-4 py-2.5 rounded-xl text-sm font-medium border border-app text-app hover:bg-app-muted transition-colors disabled:opacity-50">
                Save as PDF
              </button>
              <button type="button" onClick={() => downloadCsv(monthTransactions, fileName)} disabled={monthTransactions.length === 0} className="px-4 py-2.5 rounded-xl text-sm font-medium border border-app text-app hover:bg-app-muted transition-colors disabled:opacity-50">
                Export CSV
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className={summaryCardClass}>
                <p className="text-app-muted text-sm font-medium">Total Income</p>
                <p className="mt-1 text-xl font-bold text-app-income">{formatCurrency(report.totalIncome)}</p>
              </div>
              <div className={summaryCardClass}>
                <p className="text-app-muted text-sm font-medium">Total Expenses</p>
                <p className="mt-1 text-xl font-bold text-app-expense">{formatCurrency(report.totalExpense)}</p>
              </div>
              <div className={summaryCardClass}>
                <p className="text-app-muted text-sm font-medium">Net Savings</p>
                <p className={`mt-1 text-xl font-bold ${report.netSavings >= 0 ? 'text-app-income' : 'text-app-expense'}`}>{formatCurrency(report.netSavings)}</p>
              </div>
              <div className={summaryCardClass}>
                <p className="text-app-muted text-sm font-medium">Highest Spending</p>
                <p className="mt-1 text-lg font-bold text-app truncate">
                  {report.highestSpendingCategory ? `${report.highestSpendingCategory.name} (${formatCurrency(report.highestSpendingCategory.amount)})` : 'N/A'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className={cardClass + ' p-6'}>
                <h2 className="text-base font-semibold text-app mb-4">Income vs Expense</h2>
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
              </div>

              <div className={cardClass + ' p-6'}>
                <h2 className="text-base font-semibold text-app mb-4">Expense by Category</h2>
                {categoryData.length === 0 ? (
                  <div className="h-64 flex items-center justify-center text-app-muted">No expense data for this month</div>
                ) : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={categoryData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={2} dataKey="value" label={({ name }) => name}>
                          {categoryData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                        </Pie>
                        <Tooltip formatter={(v) => formatCurrency(v)} contentStyle={{ borderRadius: '12px', border: '1px solid hsl(var(--color-border))' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>

            <section className={cardClass}>
              <h2 className="text-base font-semibold text-app p-4 border-b border-app-light">Category Breakdown</h2>
              <div className="divide-y divide-app-light">
                {Object.entries(report.categoryTotals).length === 0 ? (
                  <div className="p-12 text-center text-app-muted">No expenses this month</div>
                ) : (
                  Object.entries(report.categoryTotals)
                    .sort((a, b) => b[1] - a[1])
                    .map(([name, amount]) => {
                      const pct = report.totalExpense > 0 ? (amount / report.totalExpense) * 100 : 0
                      return (
                        <div key={name} className="flex items-center gap-4 px-4 py-3.5">
                          <span className="font-medium text-app flex-1">{name}</span>
                          <span className="text-app-muted">{formatCurrency(amount)}</span>
                          <span className="text-sm text-app-subtle w-12 text-right">{pct.toFixed(1)}%</span>
                          <div className="w-24 h-2 bg-app-muted rounded-full overflow-hidden">
                            <div className="h-full rounded-full" style={{ width: `${Math.min(pct, 100)}%`, backgroundColor: 'hsl(var(--color-primary))' }} />
                          </div>
                        </div>
                      )
                    })
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </Layout>
  )
}
