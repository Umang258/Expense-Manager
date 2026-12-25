import { useSyncExternalStore } from 'react'

const query = window.matchMedia('(min-width: 64rem)') // the same width as "lg:" in class names
const subscribe = (fn) => {
  query.addEventListener('change', fn)
  return () => query.removeEventListener('change', fn)
}

export const useWide = () => useSyncExternalStore(subscribe, () => query.matches)
