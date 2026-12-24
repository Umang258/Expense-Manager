import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { useAuth } from '../context/AuthContext'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm()

  const onSubmit = async ({ email, password }) => {
    setError('')
    try {
      await login(email, password)
      navigate('/')
    } catch (err) {
      setError(err.message || 'Failed to sign in')
    }
  }

  return (
    <div className="min-h-screen flex">
      <div
        className="hidden lg:flex lg:w-[45%] p-12 flex-col justify-between"
        style={{ background: 'linear-gradient(135deg, hsl(var(--color-primary)) 0%, hsl(var(--color-secondary)) 100%)' }}
      >
        <div className="text-white/90 text-xs font-semibold tracking-widest uppercase">Expense Manager</div>
        <div>
          <h2 className="text-3xl font-bold text-white leading-tight max-w-xs">
            Take control of your money
          </h2>
          <p className="mt-4 text-white/85 text-base max-w-xs leading-relaxed">
            Track expenses, monitor income, and build better spending habits—all in one place.
          </p>
        </div>
        <div className="flex gap-8 text-white/75 text-sm">
          <span>Dashboard</span>
          <span>Reports</span>
          <span>Categories</span>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-8 bg-app">
        <div className="w-full max-w-[400px]">
          <div className="lg:hidden text-center mb-10">
            <h1 className="text-2xl font-bold text-app">Expense Manager</h1>
            <p className="text-app-muted mt-1.5">Sign in to continue</p>
          </div>

          <div className="bg-app-elevated rounded-2xl shadow-app-lg border border-app-light p-8">
            <h1 className="text-xl font-semibold text-app mb-1">Welcome back</h1>
            <p className="text-app-muted text-sm mb-6">Enter your credentials to sign in</p>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              {error && (
                <div className="p-3 rounded-xl text-sm border" style={{ backgroundColor: 'hsl(var(--color-error-bg))', borderColor: 'hsl(var(--color-error) / 0.3)', color: 'hsl(var(--color-error))' }} role="alert">
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="email" className="block text-sm font-medium text-app mb-2">Email</label>
                <input
                  id="email"
                  type="email"
                  {...register('email', { required: 'Email is required' })}
                  className="w-full px-4 py-3 rounded-xl border border-app bg-app-muted/30 text-app placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.25)] focus:border-[hsl(var(--color-primary))] transition-shadow"
                  placeholder="name@example.com"
                  autoComplete="email"
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-app mb-2">Password</label>
                <input
                  id="password"
                  type="password"
                  {...register('password', { required: 'Password is required' })}
                  className="w-full px-4 py-3 rounded-xl border border-app bg-app-muted/30 text-app placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.25)] focus:border-[hsl(var(--color-primary))] transition-shadow"
                  placeholder="Enter your password"
                  autoComplete="current-password"
                />
                <p className="mt-2 text-right text-sm">
                  <Link to="/forgot-password" className="font-medium hover:underline" style={{ color: 'hsl(var(--color-primary))' }}>
                    Forgot password?
                  </Link>
                </p>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 rounded-xl text-white font-semibold focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary))] focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed transition-all bg-app-primary hover:opacity-95 shadow-app-md"
                style={{ backgroundColor: 'hsl(var(--color-primary))' }}
              >
                {isSubmitting ? 'Signing in...' : 'Sign in'}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-app-muted">
              Don't have an account?{' '}
              <Link to="/signup" className="font-semibold text-app-primary hover:underline" style={{ color: 'hsl(var(--color-primary))' }}>
                Create one
              </Link>
            </p>
          </div>

          <p className="mt-6 text-center text-xs text-app-subtle">
            By signing in, you agree to our Terms of Service and Privacy Policy
          </p>
        </div>
      </div>
    </div>
  )
}
