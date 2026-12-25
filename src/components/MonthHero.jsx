import { format, getDaysInMonth } from 'date-fns'
import HeroAmount from './HeroAmount'
import { formatCurrency } from '../utils/helpers'
import { sumAmounts } from '../utils/money'
import { dateKey } from '../utils/transactions'

// The balance, this month's totals, and a bar for the spending of each day
export default function MonthHero({ balance, report, transactions, now }) {
  const month = format(now, 'yyyy-MM')
  const today = now.getDate()
  const days = Array.from({ length: getDaysInMonth(now) }, () => [])
  for (const t of transactions) if (t.type === 'expense' && dateKey(t).startsWith(month)) days[Number(dateKey(t).slice(8)) - 1]?.push(t.amount)
  const spent = days.map(sumAmounts)
  const most = Math.max(...spent)

  return (
    <section className="hero rounded-3xl p-6 sm:p-8">
      <div className="@container">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
          <div>
            <p className="text-sm hero-muted">Current Balance</p>
            <HeroAmount>{formatCurrency(balance)}</HeroAmount>
          </div>
          <dl className="flex flex-wrap gap-x-7 sm:gap-x-8 gap-y-3 lg:pb-2">
            {[['Income', report.totalIncome], ['Spent', report.totalExpense], ['Saved', report.netSavings]].map(([label, amount]) => (
              <div key={label}>
                <dt className="text-xs sm:text-sm hero-muted">{label}</dt>
                <dd className="mt-0.5 font-semibold text-[15px] sm:text-xl whitespace-nowrap">{formatCurrency(amount)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <div className="mt-6" role="img" aria-label={most > 0 ? `Spending on each day of ${format(now, 'MMMM')}. The most was ${formatCurrency(most)} on day ${spent.indexOf(most) + 1}.` : `No spending in ${format(now, 'MMMM')} yet`}>
        <div className="flex items-end gap-[3px] h-14">
          {spent.map((amount, i) => (
            <span key={i} title={i < today ? `${i + 1} ${format(now, 'MMM')}: ${formatCurrency(amount)}` : undefined} className={`flex-1 rounded-t-sm ${i + 1 === today ? 'hero-bar-today' : 'hero-bar'}`} style={{ height: amount > 0 ? `${Math.max(12, (amount / most) * 100)}%` : '3px', opacity: amount > 0 || i + 1 === today ? 1 : 0.35 }} />
          ))}
        </div>
        <div className="mt-2 flex justify-between text-xs hero-muted">
          <span>1 {format(now, 'MMM')}</span>
          <span>Spent each day</span>
          <span>{days.length} {format(now, 'MMM')}</span>
        </div>
      </div>
    </section>
  )
}
