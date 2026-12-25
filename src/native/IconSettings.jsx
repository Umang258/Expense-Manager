import { useEffect, useState } from 'react'
import { getIcon, setIcon } from './device'

// Also in AndroidManifest.xml, DevicePlugin.java and res/values/icons.xml
const ICONS = { Green: '#16a34a', Blue: '#2563eb', Violet: '#7c3aed', Orange: '#c2410c', Rose: '#cf1746', Dark: '#111827' }

export default function IconSettings() {
  const [current, setCurrent] = useState(null)

  useEffect(() => {
    getIcon().then(setCurrent)
  }, [])

  const choose = (name) => setIcon(name).then(() => setCurrent(name)).catch((err) => alert(err.message))

  return (
    <fieldset>
      <legend className="text-sm font-medium text-app-muted mb-2">App icon</legend>
      <div className="flex flex-wrap gap-3">
        {Object.entries(ICONS).map(([name, color]) => (
          <button key={name} type="button" aria-label={`${name} icon`} aria-pressed={current === name} onClick={() => choose(name)} className={`rounded-2xl ${current === name ? 'outline-2 outline-offset-2 outline-[hsl(var(--color-text))]' : ''}`}>
            <svg viewBox="0 0 512 512" className="w-12 h-12 block" aria-hidden="true">
              <rect width="512" height="512" rx="150" fill={color} />
              <path d="M176 144h160M176 216h160M176 144h52a72 72 0 0 1 0 144h-52l124 96" fill="none" stroke="#fff" strokeWidth="34" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ))}
      </div>
      <p className="mt-2 text-sm text-app-muted">The home screen may take a moment to change. On some phones you need to put the icon there again.</p>
    </fieldset>
  )
}
