import { useState } from 'react'
import CategoryIcon from './CategoryIcon'
import CategoryModal from './CategoryModal'
import { api } from '../services/api'
import { isLocal } from '../services/mode'

const iconButton = 'p-2.5 rounded-xl text-app-muted hover:text-app hover:bg-app-muted transition-colors disabled:opacity-50'
const inputClass =
  'flex-1 min-w-0 px-4 py-2.5 rounded-xl border border-app bg-app-muted/50 text-app placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.2)] focus:border-[hsl(var(--color-primary))]'
const primaryButton = 'px-4 py-2.5 rounded-xl text-white font-medium hover:opacity-90 disabled:opacity-50 transition-opacity'
const primaryStyle = { backgroundColor: 'hsl(var(--color-primary))' }

export default function CategoryManager({ type, categories, onChanged }) {
  const [newName, setNewName] = useState('')
  const [editing, setEditing] = useState(null) // { id, name }
  const [styling, setStyling] = useState(null) // icons and colours, only on this device
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = async (action) => {
    setBusy(true)
    setError('')
    try {
      await action()
      onChanged()
      return true
    } catch (err) {
      setError(err.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  const handleAdd = async (e) => {
    e.preventDefault()
    const name = newName.trim()
    if (name && (await run(() => api.categories.create(name, type)))) setNewName('')
  }

  const handleRename = async (e) => {
    e.preventDefault()
    const name = editing.name.trim()
    if (name && (await run(() => api.categories.update(editing.id, name)))) setEditing(null)
  }

  const handleDelete = (category) => {
    const budgetNote = type === 'expense' ? ' Any budget for it will be removed.' : ''
    if (!window.confirm(`Delete "${category.name}"?${budgetNote} Your existing transactions will be kept.`)) return
    run(() => api.categories.delete(category.id))
  }

  return (
    <div className="p-6">
      {categories.length === 0 && (
        <p className="mb-4 text-app-subtle text-sm">No categories yet. Load defaults or create your own.</p>
      )}
      <ul className="grid sm:grid-cols-2 gap-2 mb-4">
        {categories.map((c) => (
          <li key={c.id} className="flex items-center rounded-xl border border-app-light pl-4 pr-1 py-1 min-w-0">
            {editing?.id === c.id ? (
              <form onSubmit={handleRename} className="flex flex-1 items-center gap-1 min-w-0">
                <input
                  autoFocus
                  aria-label={`New name for ${c.name}`}
                  value={editing.name}
                  onChange={(e) => setEditing({ id: c.id, name: e.target.value })}
                  onKeyDown={(e) => e.key === 'Escape' && setEditing(null)}
                  className="flex-1 min-w-0 py-1.5 bg-transparent border-b border-app text-app focus:outline-none focus:border-[hsl(var(--color-primary))]"
                />
                <button type="submit" disabled={busy || !editing.name.trim()} className="px-3 py-2 text-sm font-semibold disabled:opacity-50" style={{ color: 'hsl(var(--color-primary-text))' }}>
                  Save
                </button>
                <button type="button" onClick={() => setEditing(null)} className="px-2 py-2 text-sm text-app-muted">
                  Cancel
                </button>
              </form>
            ) : (
              <>
                {isLocal() && <span className="mr-3"><CategoryIcon category={c} /></span>}
                <span className="flex-1 truncate font-medium text-app">{c.name}{c.isDefault && <span className="text-sm font-normal text-app-muted"> · default</span>}</span>
                <button type="button" disabled={busy} onClick={() => { setError(''); if (isLocal()) setStyling(c); else setEditing({ id: c.id, name: c.name }) }} className={iconButton} aria-label={`${isLocal() ? 'Edit' : 'Rename'} ${c.name}`} title={isLocal() ? 'Edit' : 'Rename'}>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                </button>
                <button type="button" disabled={busy} onClick={() => handleDelete(c)} className={iconButton} aria-label={`Delete ${c.name}`} title="Delete">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      {error && <p className="mb-3 text-sm" role="alert" style={{ color: 'hsl(var(--color-error))' }}>{error}</p>}
      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder={`New ${type} category`}
          aria-label={`New ${type} category`}
          className={inputClass}
        />
        <button type="submit" disabled={busy || !newName.trim()} className={primaryButton} style={primaryStyle}>
          Add
        </button>
      </form>
      {styling && <CategoryModal category={styling} onClose={() => setStyling(null)} onSaved={onChanged} />}
    </div>
  )
}
