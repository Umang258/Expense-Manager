import { useCallback, useEffect, useState } from 'react'
import { api } from '../services/api'
import { isLocal } from '../services/mode'

const load = async () => (isLocal() ? Promise.all([api.goals.list(), api.people.list()]) : [[], []])

// Goals and lending exist only when records are kept on this device
export function usePlanning() {
  const [[goals, people], setData] = useState([[], []])
  const [error, setError] = useState(null)
  const refetch = useCallback(() => load().then(setData, setError), [])

  useEffect(() => {
    refetch()
  }, [refetch])

  return { goals, people, error, refetch }
}
