export default function ProgressBar({ percent, color = 'primary', label }) {
  return (
    <div className="h-2 bg-app-muted rounded-full overflow-hidden" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}>
      <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(percent, 100)}%`, backgroundColor: `hsl(var(--color-${color}))` }} />
    </div>
  )
}
