import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../services/api'
import { onSync, useOutbox, withWaiting } from '../services/outbox'
import { addDuePayments } from '../services/recurring'

export function useTransactions(userId) {
  const [saved, setSaved] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const waiting = useOutbox()

  // Keeps showing the current list while it refreshes
  const fetchTransactions = useCallback(async () => {
    try {
      if (userId) await addDuePayments(userId)
      setSaved(userId ? await api.transactions.list() : [])
      setError(null)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    fetchTransactions()
    return onSync(fetchTransactions)
  }, [fetchTransactions])

  const transactions = useMemo(() => withWaiting(saved, waiting), [saved, waiting])
  return { transactions, loading, error, refetch: fetchTransactions }
}
