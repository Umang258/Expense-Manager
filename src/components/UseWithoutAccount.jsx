import { useState } from 'react'
import { useAuth } from '../context/AuthContext'

export default function UseWithoutAccount() {
  const { startOnDevice } = useAuth()
  const [error, setError] = useState('')

  const start = () => startOnDevice().catch((err) => setError(`This browser can't store your records: ${err.message}`))

  return (
    <div className="mt-6 pt-6 border-t border-app-light text-center">
      <button type="button" onClick={start} className="w-full py-3 rounded-xl font-semibold border border-app text-app hover:bg-app-muted transition-colors">
        Use without an account
      </button>
      <p className="mt-2 text-xs text-app-muted">Your records stay on this device. No email needed.</p>
      {error && <p role="alert" className="mt-2 text-sm text-app-expense">{error}</p>}
    </div>
  )
}
