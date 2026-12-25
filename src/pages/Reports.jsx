import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useCategories } from '../hooks/useCategories'
import { colorsByName } from '../utils/categoryStyle'
import { useTransactions } from '../hooks/useTransactions'
import { formatCurrency, getMonthlyReport, getReport } from '../utils/helpers'
import { tooltipProps } from '../utils/chart'
import { downloadCsv } from '../utils/transactions'
import { getPeriod, getTrend, groupTotals, inPeriod } from '../utils/reports'
import Dropdown from '../components/Dropdown'
import LoadError from '../components/LoadError'
import PrintReport from '../components/PrintReport'
import CategoryBreakdown from '../components/CategoryBreakdown'
import Layout from '../components/Layout'
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis } from 'recharts'
import { addMonths, format, startOfMonth, subMonths } from 'date-fns'
import { fieldClass } from '../utils/constants'

const CHART_COLORS = ['hsl(var(--color-primary))', 'hsl(var(--color-secondary))', '#f59e0b', 'hsl(var(--color-expense))', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16']
const PERIODS = { month: 'Month', year: 'Year', all: 'All time', custom: 'Custom' }
const GROUPS = {
  categoryName: { label: 'Category', empty: 'Uncategorized' },
  accountName: { label: 'Account', empty: 'No account', local: true },
  paymentMethod: { label: 'Payment method', empty: 'Not set' },
  merchant: { label: 'Merchant', empty: 'Not set', local: true },
}
const cardClass = 'bg-app-elevated rounded-2xl border border-app-light shadow-app overflow-hidden'
const buttonClass = 'px-4 py-2.5 rounded-xl text-sm font-medium border border-app text-app hover:bg-app-muted transition-colors disabled:opacity-50'
const axis = { tick: { fontSize: 12 }, stroke: 'hsl(var(--color-text-subtle))' }

function Arrow({ label, path, ...props }) {
  return (
    <button type="button" aria-label={label} className="p-2.5 rounded-xl border border-app hover:bg-app-muted transition-colors text-app disabled:opacity-50 disabled:cursor-not-allowed" {...props}>
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={path} /></svg>
    </button>
  )
}

export default function Reports() {
  const { user } = useAuth()
  const { transactions, loading, error, refetch } = useTransactions(user?.id)
  const { categories } = useCategories('expense')
  const [kind, setKind] = useState('month')
  const [viewDate, setViewDate] = useState(new Date())
  const [custom, setCustom] = useState({ from: format(startOfMonth(new Date()), 'yyyy-MM-dd'), to: format(new Date(), 'yyyy-MM-dd') })
  const [group, setGroup] = useState('categoryName')
  const [printing, setPrinting] = useState(false)

  const period = getPeriod(kind, viewDate, custom, transactions)
  const shown = inPeriod(transactions, period)
  const report = getReport(shown)
  const groups = groupTotals(shown, group, GROUPS[group].empty)
  const colors = group === 'categoryName' ? colorsByName(categories) : {}
  const groupLabel = GROUPS[group].label
  const fileName = kind === 'month' ? `expense-report-${format(viewDate, 'yyyy-MM')}` : `expense-report-${period.from}-to-${period.to}`
  const slices = Object.entries(groups).map(([name, value], i) => ({ name, value, color: colors[name] ?? CHART_COLORS[i % CHART_COLORS.length] }))

  const trend = getTrend(transactions, period)
  // One month on its own has nothing to compare with, so its bars show the months before too
  const bars = kind !== 'month' ? trend : Array.from({ length: 6 }, (_, i) => {
    const d = subMonths(viewDate, 5 - i)
    const r = getMonthlyReport(transactions, d.getFullYear(), d.getMonth() + 1)
    return { name: format(d, 'MMM yy'), income: r.totalIncome, expense: r.totalExpense }
  })
  const today = format(new Date(), 'yyyy-MM-dd')
  const soFar = getTrend(transactions, { ...period, to: period.to > today ? today : period.to })
  const step = kind === 'year' ? 12 : 1
  const highest = report.highestSpendingCategory
  const summary = [
    ['Total Income', formatCurrency(report.totalIncome), 'text-app-income'],
    ['Total Expenses', formatCurrency(report.totalExpense), 'text-app-expense'],
    ['Net Savings', formatCurrency(report.netSavings), report.netSavings >= 0 ? 'text-app-income' : 'text-app-expense'],
    ['Highest Spending', highest ? `${highest.name} (${formatCurrency(highest.amount)})` : 'N/A', 'text-app truncate'],
  ]

  return (
    <Layout>
      <div className="space-y-8">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h1 className="text-2xl font-semibold text-app">Reports</h1>
            {user?.local && <Link to="/invoices" className={buttonClass}>Invoices</Link>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1">
              {Object.entries(PERIODS).map(([key, label]) => (
                <button key={key} type="button" aria-pressed={kind === key} onClick={() => setKind(key)} className={`px-3 py-2 rounded-xl text-sm font-medium transition-colors ${kind === key ? 'text-white bg-app-primary' : 'text-app-muted hover:bg-app-muted'}`}>{label}</button>
              ))}
            </div>
            {(kind === 'month' || kind === 'year') && (
              <div className="flex items-center gap-2">
                <Arrow label="Earlier" path="M15 19l-7-7 7-7" onClick={() => setViewDate(subMonths(viewDate, step))} />
                <span className="px-2 py-2 font-medium text-app min-w-[130px] text-center">{period.title}</span>
                <Arrow label="Later" path="M9 5l7 7-7 7" onClick={() => setViewDate(addMonths(viewDate, step))} disabled={period.to >= today} />
              </div>
            )}
            {kind === 'custom' && (
              <div className="grid grid-cols-2 gap-2 w-full sm:w-auto">
                {['from', 'to'].map((name) => (
                  <label key={name} className="text-sm text-app-muted">
                    <span className="block mb-1">{name === 'from' ? 'From' : 'To'}</span>
                    <input type="date" value={custom[name]} onChange={(e) => setCustom((c) => ({ ...c, [name]: e.target.value }))} className={fieldClass} />
                  </label>
                ))}
              </div>
            )}
          </div>
          {kind === 'custom' && custom.from > custom.to && custom.to && <p role="alert" className="text-sm text-app-expense">The From date is after the To date.</p>}
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <div className="w-10 h-10 border-2 border-[hsl(var(--color-primary))] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : error && transactions.length === 0 ? (
          <LoadError error={error} onRetry={refetch} />
        ) : (
          <>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPrinting(true)} disabled={shown.length === 0} className={buttonClass}>Save as PDF</button>
              <button type="button" onClick={() => downloadCsv(shown, fileName)} disabled={shown.length === 0} className={buttonClass}>Export CSV</button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {summary.map(([label, value, color]) => (
                <div key={label} className={`${cardClass} p-6`}>
                  <p className="text-app-muted text-sm font-medium">{label}</p>
                  <p className={`mt-1 text-xl font-bold ${color}`}>{value}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className={`${cardClass} p-6`}>
                <h2 className="text-base font-semibold text-app mb-4">Income vs Expense</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={bars}>
                      <XAxis dataKey="name" {...axis} />
                      <YAxis tickFormatter={(v) => formatCurrency(v)} width={75} {...axis} />
                      <Tooltip {...tooltipProps} />
                      <Bar dataKey="income" fill="hsl(var(--color-income))" name="Income" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="expense" fill="hsl(var(--color-expense))" name="Expense" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className={`${cardClass} p-6`}>
                <h2 className="text-base font-semibold text-app mb-4">Saved So Far, {period.title}</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={soFar}>
                      <XAxis dataKey="name" minTickGap={24} {...axis} />
                      <YAxis tickFormatter={(v) => formatCurrency(v)} width={75} {...axis} />
                      <Tooltip {...tooltipProps} />
                      <Line dataKey="saved" name="Saved" stroke="hsl(var(--color-primary))" strokeWidth={2} dot={soFar.length === 1} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <section className={cardClass}>
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-app-light">
                <h2 className="text-base font-semibold text-app">Expenses by {groupLabel}</h2>
                <Dropdown value={group} onChange={(v) => v && setGroup(v)} options={Object.entries(GROUPS).filter(([, g]) => user?.local || !g.local).map(([value, g]) => ({ value, label: g.label }))} className="w-48" />
              </div>
              {report.totalExpense === 0 ? (
                <div className="p-12 text-center text-app-muted">No expenses in this period</div>
              ) : (
                <div className="grid lg:grid-cols-2 gap-6 items-center p-4 sm:p-6">
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={slices} stroke="hsl(var(--color-bg-elevated))" cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={2} dataKey="value">
                          {slices.map((s) => <Cell key={s.name} fill={s.color} />)}
                        </Pie>
                        <Tooltip {...tooltipProps} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <CategoryBreakdown report={{ ...report, categoryTotals: groups }} colors={Object.fromEntries(slices.map((s) => [s.name, s.color]))} />
                </div>
              )}
            </section>
          </>
        )}
      </div>
      {printing && <PrintReport title={period.title} owner={user?.email} report={report} groups={groups} groupLabel={groupLabel} transactions={shown} fileName={fileName} onDone={() => setPrinting(false)} />}
    </Layout>
  )
}
