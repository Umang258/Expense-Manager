// Whether the app keeps its records on this device, or uses an online account
const KEY = 'mode'

export const isLocal = () => localStorage.getItem(KEY) === 'local'

export function setLocal(on) {
  if (on) localStorage.setItem(KEY, 'local')
  else localStorage.removeItem(KEY)
}
