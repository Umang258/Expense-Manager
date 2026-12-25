import { useCallback, useEffect, useState } from 'react'
import { api } from '../services/api'
import { isLocal } from '../services/mode'

const load = async () => (isLocal() ? api.accounts.list() : [])

// Accounts exist only when records are kept on this device. Online accounts get an empty list.
export function useAccounts() {
  const [accounts, setAccounts] = useState([])
  const [error, setError] = useState(null)

  const refetch = useCallback(
    () =>
      load().then(
        (list) => {
          setAccounts(list)
          setError(null)
        },
        setError
      ),
    []
  )

  useEffect(() => {
    refetch()
  }, [refetch])

  return { accounts, error, refetch }
}
