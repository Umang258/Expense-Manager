import { isNative } from './platform'
import { readJson, writeJson } from '../utils/preferences'

const KEY = 'notified'
export const canNotify = () => !isNative && 'Notification' in window && 'serviceWorker' in navigator

// Shows each reminder once. Works while the app is open, also in the background.
export async function notify(items) {
  if (items.length === 0 || !canNotify() || Notification.permission !== 'granted') return
  const done = readJson(KEY, [])
  const fresh = items.filter((i) => !done.includes(i.id))
  if (fresh.length === 0) return
  writeJson(KEY, [...done, ...fresh.map((i) => i.id)].slice(-200))
  const registration = await navigator.serviceWorker.getRegistration()
  // One notification for all of them, so that opening the app doesn't cause a pile
  const lines = [...new Set(fresh.map((i) => i.text))]
  await registration?.showNotification('Expense Manager', { body: lines.join('\n'), icon: '/icon-192.png', tag: 'reminders', data: { to: fresh.length === 1 ? fresh[0].to : '/' } })
}
