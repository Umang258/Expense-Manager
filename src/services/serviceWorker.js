import { isNative } from './platform'

export async function registerServiceWorker() {
  if (!import.meta.env.PROD || isNative || !('serviceWorker' in navigator)) return
  try {
    const registration = await navigator.serviceWorker.register('/sw.js')
    // A new version downloaded last time. Switch to it now, while the page has only just opened.
    if (registration.waiting && navigator.serviceWorker.controller) {
      navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
      registration.waiting.postMessage('activate')
    }
    // An installed app can stay open for days, so look for updates when it is opened again
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') registration.update().catch(() => {})
    })
  } catch (err) {
    console.error('Offline use is not available:', err.message)
  }
}
