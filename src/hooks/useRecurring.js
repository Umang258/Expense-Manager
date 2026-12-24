import { useCallback, useEffect, useState } from 'react'
import { api } from '../services/api'
import { addDuePayments } from '../services/recurring'

async function load(userId) {
  if (!userId) return []
  await addDuePayments(userId)
  return api.recurring.list().catch(() => [])
}

export function useRecurring(userId) {
  const [recurring, setRecurring] = useState([])

  useEffect(() => {
    load(userId).then(setRecurring)
  }, [userId])

  const refetch = useCallback(async () => setRecurring(await load(userId)), [userId])

  return { recurring, refetch }
}
