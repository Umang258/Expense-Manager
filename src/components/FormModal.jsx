import { useState } from 'react'
import Modal from './Modal'

export function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-app mb-2">{label}</span>
      {children}
    </label>
  )
}

export default function FormModal({ title, action = 'Save', onSave, onClose, children }) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSave()
      onClose()
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <Modal isOpen onClose={onClose} title={title}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {children}
        {error && <p role="alert" className="text-sm" style={{ color: 'hsl(var(--color-error))' }}>{error}</p>}
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-xl font-medium border border-app text-app-muted hover:bg-app-muted transition-colors">Cancel</button>
          <button type="submit" disabled={saving} className="flex-1 py-2.5 rounded-xl font-medium text-white disabled:opacity-50" style={{ backgroundColor: 'hsl(var(--color-primary))' }}>
            {saving ? 'Saving...' : action}
          </button>
        </div>
      </form>
    </Modal>
  )
}
