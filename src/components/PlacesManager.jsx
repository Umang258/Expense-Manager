import { useState } from 'react'
import Dropdown from './Dropdown'
import FormModal, { Field } from './FormModal'
import { useList } from '../hooks/useList'
import { api } from '../services/api'
import { fieldClass } from '../utils/constants'

function PlaceModal({ place, categories, onClose, onSaved }) {
  const [form, setForm] = useState({ name: place?.name ?? '', location: place?.location ?? '', categoryId: place?.categoryId ?? '' })
  const input = (name) => ({ type: 'text', maxLength: 80, value: form[name], onChange: (e) => setForm((f) => ({ ...f, [name]: e.target.value })), className: fieldClass })
  const save = async () => {
    await api.places.save(place?.id ?? null, form)
    await onSaved()
  }
  return (
    <FormModal title={place ? 'Edit Place' : 'Add Place'} onSave={save} onClose={onClose}>
      <Field label="Merchant or shop *"><input required {...input('name')} /></Field>
      <Field label="Location"><input placeholder="Ring Road, Surat" {...input('location')} /></Field>
      <div>
        <span className="block text-sm font-medium text-app mb-2">Usual category</span>
        <Dropdown value={form.categoryId} onChange={(v) => setForm((f) => ({ ...f, categoryId: v }))} options={categories.map((c) => ({ value: c.id, label: c.name }))} placeholder="None" />
      </div>
    </FormModal>
  )
}

export default function PlacesManager({ categories }) {
  const [places, refetch] = useList('places')
  const [modal, setModal] = useState(null)
  const run = (action) => action().then(refetch, (err) => alert(err.message))
  const textButton = 'px-2 py-2 rounded-lg text-sm text-app-muted hover:text-app hover:bg-app-muted'

  return (
    <section className="bg-app-elevated rounded-2xl border border-app shadow-app overflow-hidden">
      <div className="px-6 py-4 border-b border-app-light">
        <h2 className="text-base font-semibold text-app">Saved Places</h2>
        <p className="text-sm text-app-muted mt-0.5">Shops you use often. Pick one when adding a transaction. Favourites come first.</p>
      </div>
      <div className="p-6">
        {places.length > 0 && (
          <ul className="space-y-2 mb-4">
            {places.map((p) => (
              <li key={p.id} className="flex items-center gap-1 rounded-xl border border-app-light pl-1 pr-2 py-1">
                <button type="button" onClick={() => run(() => api.places.save(p.id, { ...p, favorite: !p.favorite }))} aria-pressed={p.favorite} aria-label={`Favourite ${p.name}`} className="w-10 h-10 text-xl" style={{ color: p.favorite ? 'hsl(var(--color-warning))' : 'hsl(var(--color-text-subtle))' }}>
                  {p.favorite ? '★' : '☆'}
                </button>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-app truncate">{p.name}</p>
                  {p.location && <p className="text-sm text-app-muted truncate">{p.location}</p>}
                </div>
                <button type="button" onClick={() => setModal({ place: p })} className={textButton} aria-label={`Edit ${p.name}`}>Edit</button>
                <button type="button" onClick={() => window.confirm(`Delete ${p.name}? Your transactions are kept.`) && run(() => api.places.delete(p.id))} className={textButton} aria-label={`Delete ${p.name}`}>Delete</button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={() => setModal({})} className="px-4 py-2.5 rounded-xl text-white font-medium bg-app-primary">Add place</button>
      </div>
      {modal && <PlaceModal place={modal.place} categories={categories} onClose={() => setModal(null)} onSaved={refetch} />}
    </section>
  )
}
