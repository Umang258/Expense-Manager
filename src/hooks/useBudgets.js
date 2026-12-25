import { useEffect, useState, useCallback } from 'react'
import { api } from '../services/api'
import { onSync } from '../services/outbox'
import { addDuePayments } from '../services/recurring'

export function useBudgets(userId, year, month) {
  const [budgets, setBudgets] = useState([])
  const [loading, setLoading] = useState(true) // only the first time
  const [alerts, setAlerts] = useState([])
  const [ready, setReady] = useState(false) // false if they couldn't be loaded

  const fetchBudgets = useCallback(async () => {
    if (!userId) {
      setBudgets([])
      setLoading(false)
      return
    }
    try {
      await addDuePayments(userId)
      const list = await api.budgets.list(year, month)
      setBudgets(list)
      setReady(true)
    } catch {
      setBudgets([])
      setReady(false)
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

  return { budgets, alerts, loading, ready, refetch: () => { fetchBudgets(); fetchAlerts() } }
}
