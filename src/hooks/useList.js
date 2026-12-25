import { useCallback, useEffect, useState } from 'react'
import { api } from '../services/api'
import { isLocal } from '../services/mode'

// Lists that only exist for records kept on this device, such as places and profiles
export function useList(name) {
  const [items, setItems] = useState([])
  const refetch = useCallback(
    () => (isLocal() ? api[name].list() : Promise.resolve([])).then(setItems, (err) => console.error(`Could not load ${name}:`, err.message)),
    [name]
  )

  useEffect(() => {
    refetch()
  }, [refetch])

  return [items, refetch]
}
