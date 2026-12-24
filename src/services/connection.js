import { useSyncExternalStore } from 'react'

// navigator.onLine only knows about the local network, so failed requests count too
let reachable = true
const listeners = new Set()
const notify = () => listeners.forEach((fn) => fn())

export const isOffline = () => !navigator.onLine || !reachable

export function setReachable(value) {
  if (reachable === value) return
  reachable = value
  notify()
}

window.addEventListener('online', notify)
window.addEventListener('offline', notify)

export const useOffline = () =>
  useSyncExternalStore((fn) => {
    listeners.add(fn)
    return () => listeners.delete(fn)
  }, isOffline)
