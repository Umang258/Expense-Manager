import { useEffect, useState, useCallback } from 'react'
import { api } from '../services/api'
import { addDuePayments } from '../services/recurring'

export function useTransactions(userId) {
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchTransactions = useCallback(async () => {
    if (!userId) {
      setTransactions([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      await addDuePayments(userId)
      const list = await api.transactions.list()
      setTransactions(list)
    } catch (err) {
      setError(err)
      setTransactions([])
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    fetchTransactions()
  }, [fetchTransactions])

  return { transactions, loading, error, refetch: fetchTransactions }
}
