import { lazy, Suspense, useState } from 'react'
import { isNative } from '../services/platform'
import Personalise from './Personalise'
import { getTheme, setTheme } from '../utils/theme'
import { install, useInstallState } from '../utils/install'

const IconSettings = isNative ? lazy(() => import('../native/IconSettings')) : null

const THEMES = [
  { value: 'system', label: 'Automatic' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

export default function AppSettings({ local }) {
  const [theme, setCurrent] = useState(getTheme)
  const installState = useInstallState()

  const choose = (value) => {
    setTheme(value)
    setCurrent(value)
  }

  return (
    <section className="bg-app-elevated rounded-2xl border border-app shadow-app overflow-hidden">
      <div className="px-6 py-4 border-b border-app-light">
        <h2 className="text-base font-semibold text-app">App</h2>
        <p className="text-sm text-app-muted mt-0.5">{isNative ? 'Appearance' : 'Appearance and installing on your device'}</p>
      </div>
      <div className="p-6 space-y-6">
        <fieldset>
          <legend className="text-sm font-medium text-app-muted mb-2">Appearance</legend>
          <div className="flex flex-wrap gap-2">
            {THEMES.map((t) => (
              <button
                key={t.value}
                type="button"
                aria-pressed={theme === t.value}
                onClick={() => choose(t.value)}
                className={`px-4 py-2.5 rounded-xl text-sm font-medium border transition-colors ${theme === t.value ? 'text-white border-transparent' : 'text-app border-app hover:bg-app-muted'}`}
                style={theme === t.value ? { backgroundColor: 'hsl(var(--color-primary))' } : {}}
              >
                {t.label}
              </button>
            ))}
          </div>
        </fieldset>
        <Personalise local={local} />
        {IconSettings && <Suspense><IconSettings /></Suspense>}
        {!isNative && <div>
          <h3 className="text-sm font-medium text-app-muted mb-2">Install</h3>
          {installState === 'installed' && <p className="text-app text-sm">The app is installed on this device.</p>}
          {installState === 'ready' && (
            <button type="button" onClick={install} className="px-4 py-2.5 rounded-xl text-white font-medium hover:opacity-90" style={{ backgroundColor: 'hsl(var(--color-primary))' }}>
              Install app
            </button>
          )}
          {installState === 'manual' && (
            <ul className="text-sm text-app space-y-1 list-disc pl-5">
              <li>iPhone or iPad: open this site in Safari, tap Share, then Add to Home Screen.</li>
              <li>Android: open the Chrome menu, then tap Install app or Add to Home screen.</li>
            </ul>
          )}
        </div>}
      </div>
    </section>
  )
}
