import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { useAuth } from '../context/AuthContext'

export default function Signup() {
  const { signup } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm()

  const password = watch('password')

  const onSubmit = async ({ email, password, displayName }) => {
    setError('')
    try {
      await signup(email, password, displayName)
      navigate('/')
    } catch (err) {
      setError(err.message || 'Failed to create account')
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
            Start managing your finances today
          </h2>
          <p className="mt-4 text-white/85 text-base max-w-xs leading-relaxed">
            Create your free account and get instant insights into your spending and income.
          </p>
        </div>
        <div className="flex gap-8 text-white/75 text-sm">
          <span>Free to use</span>
          <span>Secure</span>
          <span>Real-time sync</span>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-8 bg-app overflow-y-auto">
        <div className="w-full max-w-[400px] py-6">
          <div className="lg:hidden text-center mb-10">
            <h1 className="text-2xl font-bold text-app">Expense Manager</h1>
            <p className="text-app-muted mt-1.5">Create your account</p>
          </div>

          <div className="bg-app-elevated rounded-2xl shadow-app-lg border border-app-light p-8">
            <h1 className="text-xl font-semibold text-app mb-1">Create account</h1>
            <p className="text-app-muted text-sm mb-6">Enter your details to get started</p>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              {error && (
                <div className="p-3 rounded-xl text-sm border" style={{ backgroundColor: 'hsl(var(--color-error-bg))', borderColor: 'hsl(var(--color-error) / 0.3)', color: 'hsl(var(--color-error))' }} role="alert">
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="displayName" className="block text-sm font-medium text-app mb-2">Name</label>
                <input
                  id="displayName"
                  type="text"
                  {...register('displayName')}
                  className="w-full px-4 py-3 rounded-xl border border-app bg-app-muted/30 text-app placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.25)] focus:border-[hsl(var(--color-primary))] transition-shadow"
                  placeholder="Your name"
                  autoComplete="name"
                />
              </div>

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
                {errors.email && <p className="mt-1.5 text-sm" style={{ color: 'hsl(var(--color-error))' }}>{errors.email.message}</p>}
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-app mb-2">Password</label>
                <input
                  id="password"
                  type="password"
                  {...register('password', { required: 'Password is required', minLength: { value: 6, message: 'At least 6 characters' } })}
                  className="w-full px-4 py-3 rounded-xl border border-app bg-app-muted/30 text-app placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.25)] focus:border-[hsl(var(--color-primary))] transition-shadow"
                  placeholder="Create a password (min 6 characters)"
                  autoComplete="new-password"
                />
                {errors.password && <p className="mt-1.5 text-sm" style={{ color: 'hsl(var(--color-error))' }}>{errors.password.message}</p>}
              </div>

              <div>
                <label htmlFor="confirmPassword" className="block text-sm font-medium text-app mb-2">Confirm password</label>
                <input
                  id="confirmPassword"
                  type="password"
                  {...register('confirmPassword', { required: 'Please confirm', validate: (v) => v === password || 'Passwords do not match' })}
                  className="w-full px-4 py-3 rounded-xl border border-app bg-app-muted/30 text-app placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.25)] focus:border-[hsl(var(--color-primary))] transition-shadow"
                  placeholder="Confirm your password"
                  autoComplete="new-password"
                />
                {errors.confirmPassword && <p className="mt-1.5 text-sm" style={{ color: 'hsl(var(--color-error))' }}>{errors.confirmPassword.message}</p>}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 rounded-xl text-white font-semibold focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary))] focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed transition-all shadow-app-md"
                style={{ backgroundColor: 'hsl(var(--color-primary))' }}
              >
                {isSubmitting ? 'Creating account...' : 'Create account'}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-app-muted">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold hover:underline" style={{ color: 'hsl(var(--color-primary))' }}>
                Sign in
              </Link>
            </p>
          </div>

          <p className="mt-6 text-center text-xs text-app-subtle">
            By creating an account, you agree to our Terms of Service and Privacy Policy
          </p>
        </div>
      </div>
    </div>
  )
}
