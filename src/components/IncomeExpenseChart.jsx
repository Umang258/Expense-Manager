import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { amountAxisProps, axisProps, barProps, gridProps, tooltipProps } from '../utils/chart'

const SERIES = [['income', 'Income'], ['expense', 'Expense']]

// data: [{ name, income, expense }]
export default function IncomeExpenseChart({ data, title }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 mb-4">
        <h2 className="text-base font-semibold text-app">{title}</h2>
        <ul className="flex gap-4 text-sm text-app-muted">
          {SERIES.map(([key, label]) => (
            <li key={key} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: `hsl(var(--color-chart-${key}))` }} />
              {label}
            </li>
          ))}
        </ul>
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={2}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="name" {...axisProps} />
            <YAxis {...amountAxisProps()} />
            <Tooltip {...tooltipProps} />
            {SERIES.map(([key, label]) => <Bar key={key} dataKey={key} name={label} fill={`hsl(var(--color-chart-${key}))`} {...barProps} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  )
}
