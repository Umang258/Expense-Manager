import { useEffect, useSyncExternalStore } from 'react'
import { getLockState, lockNow, onLockChange } from '../local/lock'

const KEY = 'autoLockMinutes'
export const getAutoLock = () => Number(localStorage.getItem(KEY)) || 5
export const setAutoLock = (minutes) => localStorage.setItem(KEY, minutes)

export const useLock = () => useSyncExternalStore(onLockChange, getLockState)

// Locks after a time without touching the app, including time spent in other apps
export function useAutoLock(active) {
  useEffect(() => {
    if (!active) return
    let last = Date.now()
    const check = () => {
      if (Date.now() - last >= getAutoLock() * 60000) lockNow()
    }
    const touch = () => {
      check() // a device waking up sends the touch before the timer runs
      last = Date.now()
    }
    const timer = setInterval(check, 5000)
    const events = ['pointerdown', 'keydown', 'wheel', 'touchmove']
    events.forEach((name) => window.addEventListener(name, touch, { passive: true, capture: true }))
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      events.forEach((name) => window.removeEventListener(name, touch, { capture: true }))
      document.removeEventListener('visibilitychange', check)
    }
  }, [active])
}
