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
