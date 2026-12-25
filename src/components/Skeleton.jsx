// Grey shapes in the place of what is loading, so that the page doesn't jump when it arrives
const Block = ({ className }) => <div className={`rounded-2xl border border-app-light bg-app-elevated p-6 ${className}`}><div className="h-4 w-1/3 rounded bg-app-muted" /><div className="mt-4 h-6 w-2/3 rounded bg-app-muted" /></div>

export default function Skeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-8 animate-pulse">
      <Block className="h-32" />
      <Block className="h-28" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {[1, 2, 3, 4].map((n) => <Block key={n} className="h-28" />)}
      </div>
      <Block className="h-72" />
    </div>
  )
}
