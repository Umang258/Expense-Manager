import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { createTransaction } from '../services/outbox'
import { isNative } from '../services/platform'
import { formatCurrency, formatDate } from '../utils/helpers'
import { guessCategory, parseQuickAdd } from '../utils/quickAdd'
import Dropdown from './Dropdown'

export default function QuickAdd({ transactions, categories, onAdded, receipts }) {
  const [text, setText] = useState('')
  const [chosenId, setChosenId] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState(null)
  const input = useRef(null)
  const { state, key } = useLocation()

  // Opened from the home screen widget
  useEffect(() => {
    if (!isNative || !state?.quickAdd) return
    input.current.focus()
    import('../native/device').then(({ showKeyboard }) => showKeyboard())
  }, [state, key])

  const parsed = parseQuickAdd(text)
  const category = categories.find((c) => c.id === chosenId) 
    ?? guessCategory(parsed, transactions, categories)
    ?? categories.find((c) => c.isDefault && c.type === (parsed.plus ? 'income' : 'expense'))
  const ready = parsed.amount !== null && category

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!ready || saving) return
    const { amount, date, note } = parsed
    setSaving(true)
    setMessage(null)
    try {
      await createTransaction({ type: category.type, amount, categoryId: category.id, categoryName: category.name, note, date })
      setText('')
      setChosenId('')
      setMessage({ amount, category: category.name })
      onAdded()
    } catch (err) {
      setMessage({ error: true, text: err.message || 'Failed to save transaction' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="rounded-2xl p-6 shadow-app border border-app-light bg-app-elevated">
      <form onSubmit={handleSubmit}>
        <div className="flex items-baseline justify-between gap-4 mb-3">
          <label htmlFor="quick-add" className="font-display text-base font-semibold text-app">Quick Add</label>
          {receipts && <Link to="/receipts" className="lg:hidden text-sm font-medium text-app-primary hover:underline">Receipts</Link>}
        </div>
        <div className="flex gap-2">
          <input
            ref={input}
            id="quick-add"
            type="text"
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              if (!e.target.value.trim()) setChosenId('')
              setMessage(null)
            }}
            readOnly={saving}
            autoComplete="off"
            enterKeyHint="done"
            placeholder="250 lunch yesterday"
            className="flex-1 min-w-0 px-4 py-2.5 rounded-xl border border-app bg-app-muted/30 text-app placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.25)] focus:border-[hsl(var(--color-primary))] transition-shadow"
          />
          <button
            type="submit"
            disabled={!ready || saving}
            className="px-5 py-2.5 rounded-xl font-medium text-white transition-opacity disabled:opacity-50"
            style={{ backgroundColor: 'hsl(var(--color-primary))' }}
          >
            {saving ? 'Adding...' : 'Add'}
          </button>
        </div>

        {text.trim() && (
          <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-3">
            <p className="flex-1 min-w-0 text-sm text-app-muted break-words" data-testid="quick-add-preview">
              {parsed.amount === null ? (
                'Type an amount, such as 250'
              ) : (
                <>
                  <span className={`font-semibold ${category?.type === 'income' ? 'text-app-income' : 'text-app'}`}>
                    {category && (category.type === 'income' ? 'Income ' : 'Expense ')}
                    {formatCurrency(parsed.amount)}
                  </span>
                  {' · '}{formatDate(parsed.date)}
                  {parsed.note && ` · ${parsed.note}`}
                </>
              )}
            </p>
            {parsed.amount !== null && (categories.length === 0 ? (
              <Link to="/settings" className="text-sm font-medium text-app-primary hover:underline">Add categories first</Link>
            ) : (
              <Dropdown
                value={category?.id ?? ''}
                onChange={setChosenId}
                options={[...categories]
                  .sort((a, b) => a.type.localeCompare(b.type))
                  .map((c) => ({ value: c.id, label: c.type === 'income' ? `${c.name} (income)` : c.name }))}
                placeholder="Choose a category"
                className="sm:w-56"
              />
            ))}
          </div>
        )}
        <p role="status" className={message ? `mt-3 text-sm ${message.error ? 'text-app-expense' : 'text-app-muted'}` : 'sr-only'}>
          {/* Formatted here, so that hiding amounts also hides this one */}
          {message && (message.text ?? `Added ${formatCurrency(message.amount)} to ${message.category}.`)}
        </p>
      </form>
    </section>
  )
}
