import Brand from './Brand'

// Signing in and signing up: a dark panel, above the form on phones and beside it on computers
export default function AuthPage({ headline, text, title, subtitle, children }) {
  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-app">
      <div className="hero px-6 pt-8 pb-20 lg:p-12 lg:w-[45%] lg:flex lg:flex-col lg:justify-between">
        <Brand />
        <div className="max-w-[400px] lg:max-w-md mt-8 lg:mt-0 mx-auto lg:mx-0">
          <p className="font-display font-bold text-3xl lg:text-5xl leading-[1.1]">{headline}</p>
          <p className="hidden lg:block mt-5 hero-muted leading-relaxed">{text}</p>
        </div>
        <span className="hidden lg:block" />
      </div>
      <div className="flex-1 flex items-start lg:items-center justify-center px-4 pb-8 lg:p-8">
        <main className="w-full max-w-[440px] -mt-12 lg:mt-0 bg-app-elevated rounded-3xl shadow-app-lg border border-app-light p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-app mb-1">{title}</h1>
          <p className="text-app-muted text-sm mb-6">{subtitle}</p>
          {children}
        </main>
      </div>
    </div>
  )
}
