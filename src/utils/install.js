import { useSyncExternalStore } from 'react'

let promptEvent = null
let installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
const listeners = new Set()
const notify = () => listeners.forEach((fn) => fn())

// Browsers send this once, often before Settings is open, so it is kept for later
export function initInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    promptEvent = e
    notify()
  })
  window.addEventListener('appinstalled', () => {
    promptEvent = null
    installed = true
    notify()
  })
}

export async function install() {
  const event = promptEvent
  if (!event) return
  promptEvent = null // each event can be used only once
  notify()
  await event.prompt()
}

// 'installed', 'ready' (a button can start it) or 'manual' (use the browser's menu)
export const useInstallState = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => (installed ? 'installed' : promptEvent ? 'ready' : 'manual')
  )
