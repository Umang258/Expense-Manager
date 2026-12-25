import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../services/api'
import { deleteTransaction, onSync, useOutbox, withWaiting } from '../services/outbox'
import { addDuePayments } from '../services/recurring'

export function useTransactions(userId) {
  const [saved, setSaved] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [deleted, setDeleted] = useState([])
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

  // Disappears at once, and comes back if it couldn't be deleted
  const remove = async (transaction) => {
    setDeleted((ids) => [...ids, transaction.id])
    try {
      await deleteTransaction(transaction)
    } catch (err) {
      setDeleted((ids) => ids.filter((id) => id !== transaction.id))
      throw err
    }
  }

  const transactions = useMemo(() => withWaiting(saved, waiting).filter((t) => !deleted.includes(t.id)), [saved, waiting, deleted])
  return { transactions, loading, error, refetch: fetchTransactions, remove }
}
