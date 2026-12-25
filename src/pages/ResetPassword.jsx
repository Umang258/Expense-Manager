import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { api } from '../services/api'
import { useAuth } from '../context/AuthContext'
import AuthCard from '../components/AuthCard'

export default function ResetPassword() {
  const { logout } = useAuth()
  const { hash } = useLocation()
  const token = new URLSearchParams(hash.slice(1)).get('token')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm()

  const onSubmit = async ({ password }) => {
    setError('')
    try {
      await api.auth.resetPassword(token, password)
      logout()
      setDone(true)
    } catch (err) {
      setError(err.message)
    }
  }

  if (done) {
    return (
      <AuthCard title="Password changed" subtitle="You can now sign in with your new password.">
        <Link to="/login" className="font-semibold hover:underline" style={{ color: 'hsl(var(--color-primary-text))' }}>Sign in</Link>
      </AuthCard>
    )
  }

  if (!token) {
    return (
      <AuthCard title="Link not valid" subtitle="This reset link is incomplete. Request a new one to continue.">
        <Link to="/forgot-password" className="font-semibold hover:underline" style={{ color: 'hsl(var(--color-primary-text))' }}>Request a new link</Link>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Choose a new password" subtitle="Use at least 6 characters">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        {error && (
          <div className="p-3 rounded-xl text-sm border" style={{ backgroundColor: 'hsl(var(--color-error-bg))', borderColor: 'hsl(var(--color-error) / 0.3)', color: 'hsl(var(--color-error))' }} role="alert">
            {error}
          </div>
        )}
        <div>
          <label htmlFor="password" className="block text-sm font-medium text-app mb-2">New password</label>
          <input
            id="password"
            type="password"
            {...register('password', { required: 'Password is required', minLength: { value: 6, message: 'At least 6 characters' } })}
            className="w-full px-4 py-3 rounded-xl border border-app bg-app-muted/30 text-app placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.25)] focus:border-[hsl(var(--color-primary))] transition-shadow"
            autoComplete="new-password"
          />
          {errors.password && <p className="mt-1.5 text-sm" style={{ color: 'hsl(var(--color-error))' }}>{errors.password.message}</p>}
        </div>
        <div>
          <label htmlFor="confirmPassword" className="block text-sm font-medium text-app mb-2">Confirm new password</label>
          <input
            id="confirmPassword"
            type="password"
            {...register('confirmPassword', { required: 'Please confirm', validate: (v, form) => v === form.password || 'Passwords do not match' })}
            className="w-full px-4 py-3 rounded-xl border border-app bg-app-muted/30 text-app placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.25)] focus:border-[hsl(var(--color-primary))] transition-shadow"
            autoComplete="new-password"
          />
          {errors.confirmPassword && <p className="mt-1.5 text-sm" style={{ color: 'hsl(var(--color-error))' }}>{errors.confirmPassword.message}</p>}
        </div>
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-3.5 rounded-xl text-white font-semibold focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary))] focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed transition-all hover:opacity-95 shadow-app-md"
          style={{ backgroundColor: 'hsl(var(--color-primary))' }}
        >
          {isSubmitting ? 'Saving...' : 'Change password'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm">
        <Link to="/forgot-password" className="font-semibold hover:underline" style={{ color: 'hsl(var(--color-primary-text))' }}>Request a new link</Link>
      </p>
    </AuthCard>
  )
}
