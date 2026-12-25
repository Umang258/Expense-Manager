import { formatCurrency } from './helpers'

// Shared by every chart, so tooltips follow the light or dark theme
export const tooltipProps = {
  formatter: (v) => formatCurrency(v),
  cursor: { fill: 'hsl(var(--color-bg-muted))' },
  contentStyle: {
    borderRadius: '12px',
    border: '1px solid hsl(var(--color-border))',
    backgroundColor: 'hsl(var(--color-bg-elevated))',
    color: 'hsl(var(--color-text))',
  },
}

export const axisProps = { tick: { fontSize: 12 }, axisLine: false, tickLine: false, stroke: 'hsl(var(--color-text-subtle))' }
// A new function each time, or the chart keeps the old text when amounts are hidden or shown
export const amountAxisProps = () => ({ ...axisProps, tickFormatter: (v) => formatCurrency(v), width: 72 })
export const gridProps = { vertical: false, stroke: 'hsl(var(--color-border-light))' }
export const barProps = { radius: [4, 4, 0, 0], maxBarSize: 24, animationDuration: 500 }
