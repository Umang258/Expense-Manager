export default function AuthCard({ title, subtitle, children }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-8 bg-app">
      <div className="w-full max-w-[400px] bg-app-elevated rounded-2xl shadow-app-lg border border-app-light p-8">
        <h1 className="text-xl font-semibold text-app mb-1">{title}</h1>
        <p className="text-app-muted text-sm mb-6">{subtitle}</p>
        {children}
      </div>
    </div>
  )
}
