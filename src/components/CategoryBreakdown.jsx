import { formatCurrency } from '../utils/helpers'

export default function CategoryBreakdown({ report, limit, colors = {} }) {
  const rows = Object.entries(report.categoryTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
  return (
    <ul className="space-y-4">
      {rows.map(([name, amount]) => {
        const percent = (amount / report.totalExpense) * 100
        return (
          <li key={name}>
            <div className="flex items-baseline gap-3 text-sm mb-1.5">
              <span className="flex-1 min-w-0 truncate font-medium text-app">{name}</span>
              <span className="text-app">{formatCurrency(amount)}</span>
              <span className="w-12 text-right text-app-muted">{percent.toFixed(1)}%</span>
            </div>
            <div className="h-2 bg-app-muted rounded-full overflow-hidden">
              <div className="h-full rounded-full" style={{ width: `${percent}%`, backgroundColor: colors[name] ?? 'hsl(var(--color-primary))' }} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}
