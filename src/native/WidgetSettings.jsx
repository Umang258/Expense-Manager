import { useEffect, useState } from 'react'
import { addWidget, canAddWidgets } from './widgets'

const WIDGETS = { month: 'This month', days: 'Last 16 weeks', add: 'Quick add' }

export default function WidgetSettings() {
  const [canAdd, setCanAdd] = useState(false)

  useEffect(() => {
    canAddWidgets().then(setCanAdd)
  }, [])

  return (
    <section className="bg-app-elevated rounded-2xl border border-app shadow-app">
      <div className="px-6 py-4 border-b border-app-light">
        <h2 className="text-base font-semibold text-app">Widgets</h2>
        <p className="text-sm text-app-muted mt-0.5">Your spending on the home screen</p>
      </div>
      <div className="p-6 space-y-4 text-sm text-app">
        {canAdd ? (
          <div className="flex flex-wrap gap-2">
            {Object.entries(WIDGETS).map(([name, label]) => (
              <button key={name} type="button" onClick={() => addWidget(name).catch((err) => alert(err.message))} className="px-4 py-2.5 rounded-xl font-medium border border-app hover:bg-app-muted transition-colors">
                Add {label}
              </button>
            ))}
          </div>
        ) : (
          <p>Hold your finger on an empty part of the home screen, choose Widgets, then Expense Manager.</p>
        )}
        <p className="text-app-muted">Anyone who sees your home screen can read them. They show no records while the lock is on or amounts are hidden.</p>
      </div>
    </section>
  )
}
