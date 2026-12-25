import { useState } from 'react'
import Dropdown from './Dropdown'
import FormModal, { Field } from './FormModal'
import { useAuth } from '../context/AuthContext'
import { useList } from '../hooks/useList'
import { canAdd } from '../utils/plan'
import PremiumNote from './PremiumNote'
import { api } from '../services/api'
import { fieldClass } from '../utils/constants'

const KINDS = [{ value: 'personal', label: 'Personal' }, { value: 'business', label: 'Business' }, { value: 'family', label: 'Family' }, { value: 'freelance', label: 'Freelance' }]

function ProfileModal({ profile, onClose, onSaved }) {
  const [name, setName] = useState(profile?.name ?? '')
  const [kind, setKind] = useState(profile?.kind ?? 'business')
  const save = async () => {
    await api.profiles.save(profile?.id ?? null, { name, kind })
    await onSaved()
  }
  return (
    <FormModal title={profile ? 'Edit Profile' : 'Add Profile'} onSave={save} onClose={onClose}>
      <Field label="Name *"><input type="text" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} /></Field>
      <div>
        <span className="block text-sm font-medium text-app mb-2">Type</span>
        <Dropdown value={kind} onChange={(v) => v && setKind(v)} options={KINDS} />
      </div>
    </FormModal>
  )
}

export default function ProfileManager() {
  const { user, switchProfile } = useAuth()
  const [profiles, refetch] = useList('profiles')
  const [modal, setModal] = useState(null)
  const buttonClass = 'px-3 py-2 rounded-xl text-sm font-medium border border-app text-app hover:bg-app-muted'

  const remove = async (p) => {
    if (window.prompt(`This deletes ${p.name} with all its accounts, transactions, budgets and receipts. Type its name to confirm.`)?.trim() !== p.name) return
    await api.profiles.delete(p.id).then(refetch, (err) => alert(err.message))
  }

  return (
    <section className="bg-app-elevated rounded-2xl border border-app shadow-app overflow-hidden">
      <div className="px-6 py-4 border-b border-app-light">
        <h2 className="text-base font-semibold text-app">Profiles</h2>
        <p className="text-sm text-app-muted mt-0.5">Keep personal, business or family money apart. Each has its own accounts, categories, budgets and reports.</p>
      </div>
      <div className="p-6">
        <ul className="space-y-2 mb-4">
          {profiles.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-app-light px-4 py-2">
              <span className="flex-1 min-w-[120px]">
                <span className="block font-medium text-app">{p.name}</span>
                <span className="block text-sm text-app-muted">{KINDS.find((k) => k.value === p.kind)?.label}{p.id === user.profile && ' · Open now'}</span>
              </span>
              {p.id !== user.profile && <button type="button" onClick={() => switchProfile(p.id).catch((err) => alert(err.message))} className={buttonClass}>Open</button>}
              <button type="button" onClick={() => setModal({ profile: p })} className={buttonClass}>Edit</button>
              {p.id !== 'main' && p.id !== user.profile && <button type="button" onClick={() => remove(p)} className={buttonClass}>Delete</button>}
            </li>
          ))}
        </ul>
        {canAdd('profiles') ? <button type="button" onClick={() => setModal({})} className="px-4 py-2.5 rounded-xl text-white font-medium bg-app-primary">Add profile</button> : <PremiumNote />}
      </div>
      {modal && <ProfileModal profile={modal.profile} onClose={() => setModal(null)} onSaved={refetch} />}
    </section>
  )
}
