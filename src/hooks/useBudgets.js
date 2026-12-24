import { useEffect, useState, useCallback } from 'react'
import { api } from '../services/api'
import { onSync } from '../services/outbox'
import { addDuePayments } from '../services/recurring'

export function useBudgets(userId, year, month) {
  const [budgets, setBudgets] = useState([])
  const [loading, setLoading] = useState(true)
  const [alerts, setAlerts] = useState([])

  const fetchBudgets = useCallback(async () => {
    if (!userId) {
      setBudgets([])
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      await addDuePayments(userId)
      const list = await api.budgets.list(year, month)
      setBudgets(list)
    } catch {
      setBudgets([])
    } finally {
      setLoading(false)
    }
  }, [userId, year, month])

  const fetchAlerts = useCallback(async () => {
    if (!userId) return
    try {
      await addDuePayments(userId)
      const list = await api.budgets.alerts(year, month)
      setAlerts(list)
    } catch {
      setAlerts([])
    }
  }, [userId, year, month])

  useEffect(() => {
    fetchBudgets()
    return onSync(fetchBudgets)
  }, [fetchBudgets])

  useEffect(() => {
    fetchAlerts()
    return onSync(fetchAlerts)
  }, [fetchAlerts])

  return { budgets, alerts, loading, refetch: () => { fetchBudgets(); fetchAlerts() } }
}
