import { addDays, format } from 'date-fns'
import { Link } from 'react-router-dom'
import { formatCurrency, formatDate } from '../utils/helpers'

export default function UpcomingPayments({ recurring }) {
  const limit = format(addDays(new Date(), 30), 'yyyy-MM-dd')
  const upcoming = recurring.filter((r) => r.nextDay && r.nextDay <= limit)
  if (upcoming.length === 0) return null
  return (
    <section className="rounded-2xl p-6 shadow-app border border-app-light bg-app-elevated">
      <div className="flex items-center justify-between gap-4 mb-4">
        <h2 className="text-base font-semibold text-app">Upcoming (next 30 days)</h2>
        <Link to="/settings" className="text-sm font-medium text-app-primary hover:underline">Manage</Link>
      </div>
      <ul className="space-y-3">
        {upcoming.slice(0, 5).map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-4 text-sm">
            <span className="min-w-0 truncate text-app">
              {r.note || r.categoryName} <span className="text-app-muted">· {formatDate(r.nextDay)}</span>
            </span>
            <span className={`font-semibold ${{ income: 'text-app-income', expense: 'text-app-expense', transfer: 'text-app' }[r.type]}`}>
              {{ income: '+', expense: '-', transfer: '' }[r.type]}{formatCurrency(r.amount)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
