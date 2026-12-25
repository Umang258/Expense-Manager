import { format } from 'date-fns'
import { Link } from 'react-router-dom'
import { isDueSoon } from '../local/creditCard'
import { formatCurrency, formatDate } from '../utils/helpers'

// Credit card payments and loans that are due within a week, or late
export default function DueSoon({ accounts, people }) {
  const today = format(new Date(), 'yyyy-MM-dd')
  const items = [
    ...accounts
      .filter((a) => a.card?.amountDue > 0)
      .map((a) => ({ key: a.id, to: '/accounts', day: a.card.dueDate, text: `Pay ${a.name}`, amount: a.card.amountDue, currency: a.currency })),
    ...people
      .filter((p) => p.balance !== 0)
      .map((p) => ({ key: p.id, to: '/planning', day: p.dueDay, text: p.balance > 0 ? `${p.name} owes you` : `Pay back ${p.name}`, amount: Math.abs(p.balance) })),
  ]
    .filter((i) => isDueSoon(i.day, today))
    .sort((a, b) => a.day.localeCompare(b.day))
  if (items.length === 0) return null

  return (
    <section className="rounded-2xl p-6 shadow-app border border-app-light bg-app-elevated">
      <h2 className="text-base font-semibold text-app mb-4">Due Soon</h2>
      <ul className="space-y-3">
        {items.map((i) => (
          <li key={i.key} className="flex items-center justify-between gap-4 text-sm">
            <Link to={i.to} className="min-w-0 truncate text-app hover:underline">
              {i.text}{' '}
              <span className={i.day < today ? 'text-app-expense font-medium' : 'text-app-muted'}>
                · {i.day < today ? `late, was due ${formatDate(i.day)}` : i.day === today ? 'today' : formatDate(i.day)}
              </span>
            </Link>
            <span className="font-semibold text-app">{formatCurrency(i.amount, i.currency)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
