import { useCallback, useEffect, useState } from 'react'
import Dropdown from './Dropdown'
import { useAccounts } from '../hooks/useAccounts'
import { api } from '../services/api'
import { fieldClass } from '../utils/constants'
import { currencyOptions } from '../utils/currencies'

export default function MoneySettings() {
  const { accounts, refetch } = useAccounts()
  const [settings, setSettings] = useState(null)
  const [business, setBusiness] = useState({ name: '', details: '' })
  const [message, setMessage] = useState({ text: '' })
  const load = useCallback(() => api.profiles.settings().then((s) => { setSettings(s); setBusiness(s.business) }, (err) => setMessage({ text: err.message, bad: true })), [])
  useEffect(() => {
    load()
  }, [load])

  const run = (action, text) => action().then(() => { setMessage({ text }); return Promise.all([load(), refetch()]) }, (err) => setMessage({ text: err.message, bad: true }))
  const setCurrency = (code) =>
    code && code !== settings.currency && run(async () => {
      await api.profiles.setCurrency(code)
      localStorage.setItem('currencyChanged', String(Date.now())) // other open tabs reload, see main.jsx
    }, `This profile now uses ${code}.`)

  if (!settings) return null
  const used = [...new Set(accounts.filter((a) => a.foreign).map((a) => a.currency))]
  const buttonClass = 'px-4 py-2.5 rounded-xl font-medium border border-app text-app hover:bg-app-muted'
  return (
    <section className="bg-app-elevated rounded-2xl border border-app shadow-app overflow-hidden">
      <div className="px-6 py-4 border-b border-app-light">
        <h2 className="text-base font-semibold text-app">Currency & Invoices</h2>
        <p className="text-sm text-app-muted mt-0.5">For the profile that is open now</p>
      </div>
      <div className="p-6 space-y-6 text-sm text-app">
        <div className="space-y-2">
          <h3 className="font-medium">Main currency</h3>
          <Dropdown value={settings.currency} onChange={setCurrency} options={currencyOptions} />
          <p className="text-app-muted">Used for reports and budgets. It can only be changed before you add any amounts. Accounts can have a different currency.</p>
        </div>
        {used.length > 0 && (
          <div className="space-y-2">
            <h3 className="font-medium">Exchange rates</h3>
            {used.map((code) => (
              <form key={`${code}:${settings.rates[code]}`} onSubmit={(e) => { e.preventDefault(); run(() => api.profiles.setRate(code, new FormData(e.target).get('rate')), `Rate for ${code} saved.`) }} className="flex items-center gap-2">
                <label className="flex flex-1 items-center gap-2">
                  <span className="whitespace-nowrap">1 {code} =</span>
                  <input name="rate" type="number" step="any" min="0" required defaultValue={settings.rates[code]} className={fieldClass} />
                  <span>{settings.currency}</span>
                </label>
                <button type="submit" className={buttonClass}>Save</button>
              </form>
            ))}
            <p className="text-app-muted">You enter these yourself; they aren't updated online. Entries you already saved keep the rate they were saved with.</p>
          </div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); run(() => api.profiles.setBusiness(business), 'Invoice details saved.') }} className="space-y-2">
          <h3 className="font-medium">Your details on invoices</h3>
          <input type="text" aria-label="Your name or business" placeholder="Your name or business" maxLength={100} value={business.name} onChange={(e) => setBusiness((b) => ({ ...b, name: e.target.value }))} className={fieldClass} />
          <textarea aria-label="Address, tax number and payment details" placeholder="Address, tax number, how to pay you" rows={3} maxLength={500} value={business.details} onChange={(e) => setBusiness((b) => ({ ...b, details: e.target.value }))} className={fieldClass} />
          <button type="submit" className={buttonClass}>Save details</button>
        </form>
        <p role="status" className={message.text ? (message.bad ? 'text-app-expense' : '') : 'sr-only'}>{message.text}</p>
      </div>
    </section>
  )
}
