import { useState } from 'react'
import Dropdown from './Dropdown'
import { ACCENTS, getAccent, setAccent } from '../utils/theme'
import { DASHBOARD_SECTIONS, getDashboard, getStartPage, START_PAGES, writeJson } from '../utils/preferences'

export default function Personalise({ local }) {
  const [accent, setCurrent] = useState(getAccent)
  const [start, setStart] = useState(getStartPage)
  const [sections, setSections] = useState(getDashboard)
  const save = (next) => {
    writeJson('dashboard', next)
    setSections(next)
  }
  const move = (index, by) => {
    const next = [...sections]
    next.splice(index + by, 0, ...next.splice(index, 1))
    save(next)
  }
  const pages = Object.entries(START_PAGES).filter(([path]) => local || ['/', '/reports'].includes(path))

  return (
    <>
      <fieldset>
        <legend className="text-sm font-medium text-app-muted mb-2">Colour</legend>
        <div className="flex flex-wrap gap-3">
          {Object.entries(ACCENTS).map(([name, { label, color }]) => (
            <button key={name} type="button" aria-label={label} title={label} aria-pressed={accent === name} onClick={() => { setAccent(name); setCurrent(name) }} className={`w-9 h-9 rounded-full ${accent === name ? 'outline-2 outline-offset-2 outline-[hsl(var(--color-text))]' : ''}`} style={{ backgroundColor: color }} />
          ))}
        </div>
      </fieldset>
      <div>
        <h3 className="text-sm font-medium text-app-muted mb-2">Open the app on</h3>
        <Dropdown value={start} onChange={(v) => { if (v) { localStorage.setItem('startPage', v); setStart(v) } }} options={pages.map(([value, label]) => ({ value, label }))} className="max-w-60" />
      </div>
      <details>
        <summary className="text-sm font-medium text-app cursor-pointer py-1">Choose what the dashboard shows</summary>
        <ul className="mt-2 space-y-1 text-sm">
          {sections.map(({ id, hidden }, i) => (
            <li key={id} className="flex items-center gap-1 rounded-xl border border-app-light pl-3 pr-1 py-1">
              <label className="flex flex-1 items-center gap-3 text-app">
                <input type="checkbox" checked={!hidden} onChange={(e) => save(sections.map((s) => (s.id === id ? { id, hidden: !e.target.checked } : s)))} className="w-5 h-5" style={{ accentColor: 'hsl(var(--color-primary))' }} />
                {DASHBOARD_SECTIONS[id]}
              </label>
              <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${DASHBOARD_SECTIONS[id]} up`} className="w-10 h-10 rounded-lg text-app-muted hover:bg-app-muted disabled:opacity-30">↑</button>
              <button type="button" disabled={i === sections.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${DASHBOARD_SECTIONS[id]} down`} className="w-10 h-10 rounded-lg text-app-muted hover:bg-app-muted disabled:opacity-30">↓</button>
            </li>
          ))}
        </ul>
      </details>
    </>
  )
}
