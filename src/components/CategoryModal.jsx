import { useState } from 'react'
import CategoryIcon from './CategoryIcon'
import FormModal, { Field } from './FormModal'
import { api } from '../services/api'
import { CATEGORY_COLORS, CATEGORY_ICONS } from '../utils/categoryStyle'
import { fieldClass } from '../utils/constants'

export default function CategoryModal({ category, onClose, onSaved }) {
  const [form, setForm] = useState({ name: category.name, icon: category.icon ?? '', color: category.color ?? '', isDefault: Boolean(category.isDefault) })
  const set = (name, value) => setForm((f) => ({ ...f, [name]: value }))

  const save = async () => {
    if (form.name.trim() !== category.name) await api.categories.update(category.id, form.name)
    await api.categories.style(category.id, form)
    onSaved()
  }

  const chosen = 'outline-2 outline-offset-1 outline-[hsl(var(--color-primary))]'
  return (
    <FormModal title="Edit Category" onSave={save} onClose={onClose}>
      <div className="flex items-end gap-3">
        <div className="pb-1"><CategoryIcon category={form} /></div>
        <div className="flex-1"><Field label="Name *"><input type="text" required maxLength={60} value={form.name} onChange={(e) => set('name', e.target.value)} className={fieldClass} /></Field></div>
      </div>
      <fieldset>
        <legend className="text-sm font-medium text-app mb-2">Icon</legend>
        <div className="grid grid-cols-8 gap-1">
          {CATEGORY_ICONS.map((icon) => (
            <button key={icon} type="button" aria-label={`Icon ${icon}`} aria-pressed={form.icon === icon} onClick={() => set('icon', form.icon === icon ? '' : icon)} className={`h-9 rounded-lg text-lg hover:bg-app-muted ${form.icon === icon ? chosen : ''}`}>
              {icon}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-medium text-app mb-2">Colour</legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORY_COLORS.map((color, i) => (
            <button key={color} type="button" aria-label={`Colour ${i + 1}`} aria-pressed={form.color === color} onClick={() => set('color', color)} className={`w-8 h-8 rounded-full ${form.color === color ? chosen : ''}`} style={{ backgroundColor: color }} />
          ))}
        </div>
      </fieldset>
      <label className="flex items-start gap-3 text-sm text-app">
        <input type="checkbox" checked={form.isDefault} onChange={(e) => set('isDefault', e.target.checked)} className="mt-0.5 w-5 h-5 shrink-0" style={{ accentColor: 'hsl(var(--color-primary))' }} />
        Choose this category for me when nothing else fits
      </label>
    </FormModal>
  )
}
