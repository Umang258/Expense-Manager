import Brand from './Brand'

export default function AuthCard({ title, subtitle, children }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 p-4 bg-app">
      <Brand className="text-app" />
      <div className="w-full max-w-[400px] bg-app-elevated rounded-3xl shadow-app-lg border border-app-light p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-app mb-1">{title}</h1>
        <p className="text-app-muted text-sm mb-6">{subtitle}</p>
        {children}
      </div>
    </div>
  )
}
