import { useCallback, useEffect, useState } from 'react'
import { api } from '../services/api'
import { onSync } from '../services/outbox'
import { addDuePayments } from '../services/recurring'

async function load(userId) {
  if (!userId) return []
  try {
    await addDuePayments(userId)
    return await api.recurring.list()
  } catch {
    return null
  }
}

const NONE = []

export function useRecurring(userId) {
  const [recurring, setRecurring] = useState() // null if it couldn't be loaded

  const refetch = useCallback(async () => setRecurring(await load(userId)), [userId])

  useEffect(() => {
    load(userId).then(setRecurring)
    return onSync(refetch)
  }, [userId, refetch])

  return { recurring: recurring ?? NONE, loading: recurring === undefined, ready: Boolean(recurring), refetch }
}
