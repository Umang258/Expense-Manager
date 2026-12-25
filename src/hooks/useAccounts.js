import { useCallback, useEffect, useState } from 'react'
import { api } from '../services/api'
import { isLocal } from '../services/mode'

const load = async () => (isLocal() ? api.accounts.list() : [])

// Accounts exist only when records are kept on this device. Online accounts get an empty list.
export function useAccounts() {
  const [accounts, setAccounts] = useState([])
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(isLocal)

  const refetch = useCallback(
    () =>
      load().then(
        (list) => {
          setAccounts(list)
          setError(null)
        },
        setError
      ).finally(() => setLoading(false)),
    []
  )

  useEffect(() => {
    refetch()
  }, [refetch])

  return { accounts, loading, error, refetch }
}
