import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { initInstall } from './utils/install'
import { initTheme } from './utils/theme'
import { registerServiceWorker } from './services/serviceWorker'

initTheme()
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

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
