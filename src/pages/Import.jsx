import { useState } from 'react'
import { Link } from 'react-router-dom'
import Dropdown from '../components/Dropdown'
import Layout from '../components/Layout'
import { useAuth } from '../context/AuthContext'
import { useAccounts } from '../hooks/useAccounts'
import { useCategories } from '../hooks/useCategories'
import { useTransactions } from '../hooks/useTransactions'
import { api } from '../services/api'
import { COLUMNS, DATE_FORMATS, findHeader, guessDateFormat, guessMapping, markDuplicates, parseCsv, readRows } from '../utils/csv'
import { formatCurrency, formatDate } from '../utils/helpers'

const MAX_ROWS = 10000
const PAGE_SIZE = 50
const cardClass = 'rounded-2xl p-4 sm:p-6 border border-app-light bg-app-elevated shadow-app space-y-4'

function Choice({ label, ...props }) {
  return (
    <div>
      <span className="block text-sm font-medium text-app mb-1.5">{label}</span>
      <Dropdown {...props} />
    </div>
  )
}

export default function Import() {
  const { user } = useAuth()
  const { accounts } = useAccounts()
  const { categories } = useCategories()
  const { transactions, refetch } = useTransactions(user?.id)
  const [file, setFile] = useState(null) // { name, headers, rows }
  const [mapping, setMapping] = useState({})
  const [options, setOptions] = useState({ dateFormat: 'dmy', positive: 'expense', accountId: '', expense: '', income: '', createCategories: true })
  const [changed, setChanged] = useState({}) // rows ticked or unticked by the user
  const [visible, setVisible] = useState(PAGE_SIZE)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState({ text: '' })

  const open = accounts.filter((a) => !a.closed)
  const account = open.find((a) => a.id === options.accountId) ?? open[0]
  const byType = (type) => categories.filter((c) => c.type === type)
  const fallback = Object.fromEntries(['expense', 'income'].map((type) => {
    const list = byType(type)
    return [type, options[type] || (list.find((c) => c.isDefault) ?? list.find((c) => c.name === 'Other') ?? list[0])?.id]
  }))
  const set = (name) => (value) => {
    setOptions((o) => ({ ...o, [name]: value }))
    setChanged({})
  }

  const choose = async (e) => {
    const chosen = e.target.files[0]
    e.target.value = ''
    if (!chosen) return
    setMessage({ text: '' })
    setFile(null)
    const all = parseCsv(await chosen.text())
    const start = findHeader(all)
    const [headers, rows] = [all[start], all.slice(start + 1)]
    if (!headers || rows.length === 0) return setMessage({ text: 'This file has no rows to import. Choose a CSV file.', bad: true })
    if (rows.length > MAX_ROWS) return setMessage({ text: `This file has ${rows.length} rows. Split it into files of at most ${MAX_ROWS}.`, bad: true })
    const guess = guessMapping(headers)
    const signed = rows.some((r) => /^\s*[(-]/.test(r[guess.amount] ?? ''))
    setOptions((o) => ({ ...o, dateFormat: guessDateFormat(rows.map((r) => r[guess.date])), positive: signed ? 'income' : 'expense' }))
    setMapping(guess)
    setChanged({})
    setVisible(PAGE_SIZE)
    setFile({ name: chosen.name, headers, rows })
  }

  const setColumn = (field, value) => {
    const next = { ...mapping }
    if (value === '') delete next[field]
    else next[field] = value
    setMapping(next)
    setChanged({})
    if (field === 'date' && value !== '') setOptions((o) => ({ ...o, dateFormat: guessDateFormat(file.rows.map((r) => r[value])) }))
  }

  const rows = file && account ? markDuplicates(readRows(file.rows, mapping, options), transactions, account.id) : []
  const isChosen = (r) => !r.error && (changed[r.index] ?? !r.duplicate)
  const chosen = rows.filter(isChosen)
  const count = (test) => rows.filter(test).length

  const save = async () => {
    setBusy(true)
    try {
      await api.transactions.importMany(chosen, { accountId: account.id, fallback, createCategories: options.createCategories })
      await refetch()
      setFile(null)
      setMessage({ text: `Imported ${chosen.length} ${chosen.length === 1 ? 'transaction' : 'transactions'} into ${account.name}.`, done: true })
    } catch (err) {
      setMessage({ text: `Nothing was imported: ${err.message}`, bad: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Layout>
      <div className="space-y-6">
        <h1 className="text-2xl lg:text-3xl font-bold text-app">Import CSV</h1>
        <section className={cardClass}>
          <p className="text-sm text-app-muted">Choose a statement from your bank, or a CSV file from another app. The file is read on this device. You can check everything before it is saved.</p>
          <label className="inline-block px-4 py-2.5 rounded-xl text-sm font-medium text-white bg-app-primary cursor-pointer">
            Choose CSV file
            <input type="file" accept=".csv,text/csv,text/plain" onChange={choose} disabled={busy} className="sr-only" />
          </label>
          {file && <p className="text-sm text-app">{file.name} · {file.rows.length} rows</p>}
          <p role="status" className={message.text ? `text-sm ${message.bad ? 'text-app-expense' : 'text-app'}` : 'sr-only'}>
            {message.text} {message.done && <Link to="/" className="text-app-primary hover:underline">See them</Link>}
          </p>
        </section>

        {file && account && (
          <>
            <section className={cardClass}>
              <h2 className="text-base font-semibold text-app">Columns</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {Object.entries(COLUMNS).map(([field, { label }]) => (
                  <Choice key={field} label={label} value={String(mapping[field] ?? '')} onChange={(v) => setColumn(field, v === '' ? '' : Number(v))} options={file.headers.map((h, i) => ({ value: String(i), label: h || `Column ${i + 1}` }))} placeholder="Not in this file" />
                ))}
              </div>
              <h2 className="text-base font-semibold text-app pt-2">Options</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <Choice label="Import into" value={account.id} onChange={(v) => v && set('accountId')(v)} options={open.map((a) => ({ value: a.id, label: `${a.name} (${a.currency})` }))} />
                <Choice label="Order of dates" value={options.dateFormat} onChange={(v) => v && set('dateFormat')(v)} options={Object.entries(DATE_FORMATS).map(([value, label]) => ({ value, label }))} />
                <Choice label="Amounts without a minus sign are" value={options.positive} onChange={(v) => v && set('positive')(v)} options={[{ value: 'expense', label: 'Expenses' }, { value: 'income', label: 'Income' }]} />
                <Choice label="Other expenses go to" value={fallback.expense} onChange={(v) => v && set('expense')(v)} options={byType('expense').map((c) => ({ value: c.id, label: c.name }))} />
                <Choice label="Other income goes to" value={fallback.income} onChange={(v) => v && set('income')(v)} options={byType('income').map((c) => ({ value: c.id, label: c.name }))} />
              </div>
              {mapping.category !== undefined && (
                <label className="flex items-center gap-3 text-sm text-app">
                  <input type="checkbox" checked={options.createCategories} onChange={(e) => set('createCategories')(e.target.checked)} className="w-5 h-5" style={{ accentColor: 'hsl(var(--color-primary))' }} />
                  Create categories that don't exist yet
                </label>
              )}
              {account.foreign && <p className="text-sm text-app-muted">Amounts are read as {account.currency}, at your saved rate of {account.rate}.</p>}
            </section>

            <section className={cardClass}>
              <h2 className="text-base font-semibold text-app">Check the rows</h2>
              <p className="text-sm text-app-muted">{chosen.length} chosen · {count((r) => r.duplicate)} already in {account.name} · {count((r) => r.error)} with problems</p>
              <ul className="divide-y divide-app-light">
                {rows.slice(0, visible).map((r) => (
                  <li key={r.index}>
                    <label className="flex items-center gap-3 py-2.5">
                      <input type="checkbox" checked={isChosen(r)} disabled={Boolean(r.error)} onChange={(e) => setChanged((c) => ({ ...c, [r.index]: e.target.checked }))} className="w-5 h-5 shrink-0" style={{ accentColor: 'hsl(var(--color-primary))' }} />
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm text-app truncate">{[r.date ? formatDate(r.date) : 'No date', r.categoryName, r.merchant, r.note].filter(Boolean).join(' · ')}</span>
                        {(r.error || r.duplicate) && <span className="block text-sm font-medium" style={{ color: `hsl(var(--color-${r.error ? 'error' : 'warning'}))` }}>{r.error || 'Looks like a duplicate'}</span>}
                      </span>
                      <span className={`text-sm font-semibold whitespace-nowrap ${r.type === 'income' ? 'text-app-income' : 'text-app-expense'}`}>{r.amount > 0 && `${r.type === 'income' ? '+' : '-'}${formatCurrency(r.amount, account.currency)}`}</span>
                    </label>
                  </li>
                ))}
              </ul>
              {rows.length > visible && <button type="button" onClick={() => setVisible((n) => n + PAGE_SIZE)} className="w-full py-2.5 rounded-xl text-sm font-medium text-app-muted hover:bg-app-muted">Show more ({rows.length - visible} left)</button>}
              <button type="button" onClick={save} disabled={busy || chosen.length === 0} className="w-full py-2.5 rounded-xl font-medium text-white bg-app-primary disabled:opacity-50">
                {busy ? 'Importing...' : `Import ${chosen.length}`}
              </button>
            </section>
          </>
        )}
      </div>
    </Layout>
  )
}
