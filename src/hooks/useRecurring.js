import { useCallback, useEffect, useState } from 'react'
import { api } from '../services/api'
import { onSync } from '../services/outbox'
import { addDuePayments } from '../services/recurring'

async function load(userId) {
  if (!userId) return []
  await addDuePayments(userId)
  return api.recurring.list().catch(() => null)
}

const NONE = []

export function useRecurring(userId) {
  const [recurring, setRecurring] = useState(null) // null until it has loaded

  const refetch = useCallback(async () => setRecurring(await load(userId)), [userId])

  useEffect(() => {
    load(userId).then(setRecurring)
    return onSync(refetch)
  }, [userId, refetch])

  return { recurring: recurring ?? NONE, ready: recurring !== null, refetch }
}
