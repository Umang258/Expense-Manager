import { Link } from 'react-router-dom'
import { formatCurrency } from '../utils/helpers'
import { getSafeToSpend } from '../utils/safeToSpend'

const cardClass = 'rounded-2xl p-6 shadow-app border border-app-light bg-app-elevated'

export default function SafeToSpend({ budgets, transactions, recurring }) {
  const overall = budgets.find((b) => b.categoryId === null && b.period !== 'year')
  if (!overall) {
    return (
      <section className={cardClass}>
        <h2 className="text-base font-semibold text-app">Safe to Spend Today</h2>
        <p className="mt-1 text-sm text-app-muted">
          Set a budget for total spending to see how much you can spend each day.{' '}
          <Link to="/settings" className="font-medium text-app-primary hover:underline">Set budget</Link>
        </p>
      </section>
    )
  }

  const { today, fromTomorrow, left, upcoming, daysLeft } = getSafeToSpend({ budget: overall.amount, transactions, recurring })
  const setAside = upcoming > 0 ? `, after setting aside ${formatCurrency(upcoming)} for upcoming payments` : ''
  let detail
  if (left < 0) {
    detail = `You're ${formatCurrency(-left)} over this month's budget${upcoming > 0 ? `, counting ${formatCurrency(upcoming)} of upcoming payments` : ''}.`
  } else {
    const days = daysLeft === 1 ? 'today, the last day of the month' : `${daysLeft} days, including today`
    detail = `${formatCurrency(left)} left for ${days}${setAside}.`
    if (today === 0 && fromTomorrow > 0) detail = `You've used today's share. You can spend ${formatCurrency(fromTomorrow)} a day from tomorrow. ${detail}`
  }

  return (
    <section className={cardClass}>
      <h2 className="text-app-muted text-sm font-medium">Safe to Spend Today</h2>
      <p className={`mt-1 text-4xl font-bold ${left < 0 ? 'text-app-expense' : today > 0 ? 'text-app-income' : 'text-app'}`}>
        {formatCurrency(today)}
      </p>
      <p className="mt-2 text-sm text-app-muted">{detail}</p>
    </section>
  )
}
