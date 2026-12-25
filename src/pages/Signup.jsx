import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { useAuth } from '../context/AuthContext'
import AuthPage from '../components/AuthPage'
import UseWithoutAccount from '../components/UseWithoutAccount'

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
    <AuthPage
      headline="Know where your money goes"
      text="Create a free account to use your records on all your devices, or keep them on this device without one."
      title="Create account"
      subtitle="Enter your details to get started"
    >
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
        <Link to="/login" className="font-semibold hover:underline" style={{ color: 'hsl(var(--color-primary-text))' }}>
          Sign in
        </Link>
      </p>
      <UseWithoutAccount />
    </AuthPage>
  )
}
