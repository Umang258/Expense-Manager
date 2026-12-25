// Privacy mode: replaces every amount on screen with dots
const KEY = 'hideAmounts'
let hidden = false
const listeners = new Set()

function set(value) {
  hidden = value
  listeners.forEach((fn) => fn())
}

export const amountsHidden = () => hidden

export function onPrivacyChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function toggleAmounts() {
  set(!hidden)
  localStorage.setItem(KEY, hidden ? '1' : '')
}

export function initPrivacy() {
  hidden = localStorage.getItem(KEY) === '1'
  // Keeps other open tabs in step
  window.addEventListener('storage', (e) => e.key === KEY && set(e.newValue === '1'))
}
