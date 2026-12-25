import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { initInstall } from './utils/install'
import { initPrivacy } from './utils/privacy'
import { getStartPage } from './utils/preferences'
import { initTheme } from './utils/theme'
import { registerServiceWorker } from './services/serviceWorker'
import { keepSignedIn } from './services/api'
import { isLocal, setLocal } from './services/mode'
import { isNative } from './services/platform'
import { setUp } from './local/api'
import { setProfile } from './local/db'
import { getLockState, onLockChangedElsewhere, refreshLock, setDeviceUnlock } from './local/lock'

initTheme()
initPrivacy()
initInstall()
registerServiceWorker()

// After a new version is published, an open tab may ask for page files that no
// longer exist. Reload to get the new version, but not repeatedly.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('reloadedAt'))
  if (Date.now() - last < 60000) return
  event.preventDefault()
  sessionStorage.setItem('reloadedAt', Date.now())
  window.location.reload()
})

// The Android app only keeps records on the phone
if (isNative) {
  setLocal(true)
  setDeviceUnlock((await import('./native/fingerprint')).fingerprint)
}

// Without an account, the database must be there before the first screen opens
if (isLocal()) {
  setProfile(localStorage.getItem('profile'))
  try {
    await refreshLock()
    if (!getLockState().locked) await setUp()
  } catch (err) {
    console.error('Could not open the database:', err.message)
  }
}
// Another tab signed in or out. All tabs share one sign-in, so this one must follow.
const userId = (saved) => JSON.parse(saved || 'null')?.id
window.addEventListener('storage', (e) => e.key === 'user' && userId(e.oldValue) !== userId(e.newValue) && window.location.reload())
keepSignedIn()
// Amounts would be read wrongly with the old currency
window.addEventListener('storage', (e) => e.key === 'currencyChanged' && isLocal() && window.location.reload())
onLockChangedElsewhere(() => isLocal() && window.location.reload())

// Opens on the page chosen in Settings
if (window.location.pathname === '/' && (isLocal() || localStorage.getItem('user'))) window.history.replaceState(null, '', getStartPage())

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
