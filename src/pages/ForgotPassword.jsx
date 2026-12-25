import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { api } from '../services/api'
import AuthCard from '../components/AuthCard'

export default function ForgotPassword() {
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm()

  const onSubmit = async ({ email }) => {
    setError('')
    try {
      await api.auth.forgotPassword(email)
      setSent(true)
    } catch (err) {
      setError(err.message)
    }
  }

  if (sent) {
    return (
      <AuthCard title="Check your email" subtitle="If an account uses that address, we've sent a link to reset the password. It expires in 1 hour. Check your spam folder if you don't see it.">
        <Link to="/login" className="font-semibold hover:underline" style={{ color: 'hsl(var(--color-primary-text))' }}>Back to sign in</Link>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Forgot your password?" subtitle="Enter your email and we'll send you a reset link">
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
          {errors.email && <p className="mt-1.5 text-sm" style={{ color: 'hsl(var(--color-error))' }}>{errors.email.message}</p>}
        </div>
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-3.5 rounded-xl text-white font-semibold focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary))] focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed transition-all hover:opacity-95 shadow-app-md"
          style={{ backgroundColor: 'hsl(var(--color-primary))' }}
        >
          {isSubmitting ? 'Sending...' : 'Send reset link'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm">
        <Link to="/login" className="font-semibold hover:underline" style={{ color: 'hsl(var(--color-primary-text))' }}>Back to sign in</Link>
      </p>
    </AuthCard>
  )
}
