export default function LoadError({ error, onRetry }) {
  return (
    <div className="rounded-2xl p-12 text-center border border-app-light bg-app-elevated" role="alert">
      <p className="font-medium text-app">Your transactions couldn't be loaded</p>
      <p className="mt-1 mb-4 text-sm text-app-muted">{error.message}</p>
      <button type="button" onClick={onRetry} className="px-4 py-2.5 rounded-xl text-white font-medium" style={{ backgroundColor: 'hsl(var(--color-primary))' }}>
        Try again
      </button>
    </div>
  )
}
