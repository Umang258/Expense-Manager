import { formatCurrency } from '../utils/helpers'
import { getInsights } from '../utils/insights'

function Insight({ name, percent, difference }) {
  const more = difference > 0
  const where = name ? ` on ${name}` : ' overall'
  const text =
    percent === -100
      ? `You haven't spent anything${where} yet this month`
      : `You spent ${Math.abs(percent)}% ${more ? 'more' : 'less'}${where}`
  return (
    <li className="flex items-start gap-3">
      <span aria-hidden="true" className={`font-bold ${more ? 'text-app-expense' : 'text-app-income'}`}>{more ? '↑' : '↓'}</span>
      <span className="text-app">
        {text} <span className="text-app-muted">({formatCurrency(Math.abs(difference))} {more ? 'more' : 'less'})</span>
      </span>
    </li>
  )
}

export default function Insights({ transactions }) {
  const { overall, categories } = getInsights(transactions)
  const items = overall ? [overall, ...categories] : categories
  if (items.length === 0) return null
  return (
    <section className="rounded-2xl p-6 shadow-app border border-app-light bg-app-elevated">
      <h2 className="text-base font-semibold text-app">Insights</h2>
      <p className="text-sm text-app-muted mb-4">This month so far, compared with the same days last month</p>
      <ul className="space-y-2 text-sm">
        {items.map((item) => <Insight key={item.name ?? 'overall'} {...item} />)}
      </ul>
    </section>
  )
}
