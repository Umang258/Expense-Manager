import { useCallback, useEffect, useState } from 'react'
import { differenceInCalendarMonths, format, parseISO } from 'date-fns'
import Layout from '../components/Layout'
import ProgressBar from '../components/ProgressBar'
import { GoalModal, GoalMoneyModal, LoanModal, PersonModal } from '../components/PlanningForms'
import { useAccounts } from '../hooks/useAccounts'
import { usePlanning } from '../hooks/usePlanning'
import { api } from '../services/api'
import { formatCurrency, formatDate } from '../utils/helpers'
import { sumAmounts } from '../utils/money'

const cardClass = 'rounded-2xl p-4 sm:p-6 shadow-app border border-app-light bg-app-elevated'
const buttonClass = 'px-3 py-2 rounded-xl text-sm font-medium border border-app text-app hover:bg-app-muted transition-colors disabled:opacity-50'
const addClass = 'px-4 py-2 rounded-xl text-sm font-medium text-white bg-app-primary'

function goalHint(goal) {
  if (goal.percent === 100) return 'Reached 🎉'
  const milestone = [75, 50, 25].find((m) => goal.percent >= m)
  const parts = [`${formatCurrency(goal.left)} to go`]
  if (goal.deadline) {
    const months = differenceInCalendarMonths(parseISO(goal.deadline), new Date()) + 1
    if (goal.deadline < format(new Date(), 'yyyy-MM-dd')) parts.push(`deadline was ${formatDate(goal.deadline)}`)
    else parts.push(`${formatCurrency(Math.ceil(goal.left / months))} a month until ${formatDate(goal.deadline)}`)
  }
  if (milestone) parts.push(`passed ${milestone}%`)
  return parts.join(' · ')
}

// changedAt is anything that changes when there is something new to show
function Entries({ load, changedAt, remove, describe }) {
  const [items, setItems] = useState(null)
  const refresh = useCallback(() => load().then(setItems, (err) => alert(err.message)), [load])

  useEffect(() => {
    refresh()
  }, [refresh, changedAt])

  const handleRemove = async (item) => {
    if (!window.confirm('Delete this entry?')) return
    try {
      await remove(item.id)
      await refresh()
    } catch (err) {
      alert(err.message)
    }
  }

  if (!items) return null
  if (items.length === 0) return <p className="mt-3 text-sm text-app-muted">Nothing recorded yet.</p>
  return (
    <ul className="mt-3 divide-y divide-app-light border-t border-app-light">
      {items.map((item) => (
        <li key={item.id} className="flex items-center justify-between gap-3 py-2 text-sm">
          <span className="flex-1 min-w-0 truncate text-app">{describe(item)} <span className="text-app-muted">· {[formatDate(item.date), item.accountName, item.note].filter(Boolean).join(' · ')}</span></span>
          <span className="font-medium text-app">{formatCurrency(Math.abs(item.amount))}</span>
          <button type="button" onClick={() => handleRemove(item)} className="px-2 py-1 rounded-lg text-app-muted hover:text-app-expense hover:bg-app-muted">Delete</button>
        </li>
      ))}
    </ul>
  )
}

function Goal({ goal, open, refetch }) {
  const [history, setHistory] = useState(false)
  const load = useCallback(() => api.goals.entries(goal.id), [goal.id])

  const remove = async () => {
    if (!window.confirm(`Delete the goal "${goal.name}" and its history? Your account balances don't change.`)) return
    await api.goals.delete(goal.id).catch((err) => alert(err.message))
    refetch()
  }

  return (
    <li className={cardClass}>
      <div className="flex items-baseline justify-between gap-3 mb-2">
        <h3 className="font-medium text-app truncate">{goal.name}</h3>
        <span className="text-sm text-app-muted whitespace-nowrap">{formatCurrency(goal.saved)} / {formatCurrency(goal.target)}</span>
      </div>
      <ProgressBar percent={goal.percent} color={goal.percent === 100 ? 'income' : 'primary'} label={goal.name} />
      <p className="mt-2 text-sm text-app-muted">{goal.percent}% · {goalHint(goal)}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => open('money', { goal })} className={buttonClass}>Add money</button>
        <button type="button" onClick={() => open('money', { goal, withdraw: true })} disabled={goal.saved <= 0} className={buttonClass}>Take out</button>
        <button type="button" onClick={() => setHistory((h) => !h)} aria-expanded={history} className={buttonClass}>History</button>
        <button type="button" onClick={() => open('goal', { goal })} className={buttonClass}>Edit</button>
        <button type="button" onClick={remove} className={buttonClass}>Delete</button>
      </div>
      {history && (
        <Entries load={load} changedAt={goal.saved} remove={async (id) => { await api.goals.deleteEntry(id); await refetch() }} describe={(e) => (e.amount < 0 ? 'Took out' : 'Added')} />
      )}
    </li>
  )
}

function Person({ person, open, refetch }) {
  const [history, setHistory] = useState(false)
  const load = useCallback(() => api.people.entries(person.id), [person.id])

  const remove = async () => {
    if (!window.confirm(`Remove ${person.name} from the list?`)) return
    await api.people.delete(person.id).catch((err) => alert(err.message))
    refetch()
  }

  const status = person.balance === 0 ? 'All settled' : person.balance > 0 ? 'Owes you' : 'You owe'
  return (
    <li className={cardClass}>
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-medium text-app truncate">{person.name}</h3>
          <p className="text-sm text-app-muted">{status}{person.dueDay && person.balance !== 0 && ` · due ${formatDate(person.dueDay)}`}</p>
        </div>
        {person.balance !== 0 && <span className={`text-xl font-bold ${person.balance > 0 ? 'text-app-income' : 'text-app-expense'}`}>{formatCurrency(Math.abs(person.balance))}</span>}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => open('loan', { person, gave: true })} className={buttonClass}>I gave</button>
        <button type="button" onClick={() => open('loan', { person, gave: false })} className={buttonClass}>I got</button>
        <button type="button" onClick={() => setHistory((h) => !h)} aria-expanded={history} className={buttonClass}>Ledger</button>
        <button type="button" onClick={() => open('person', { person })} className={buttonClass}>Edit</button>
        <button type="button" onClick={remove} className={buttonClass}>Remove</button>
      </div>
      {history && (
        <Entries load={load} changedAt={person.balance} remove={async (id) => { await api.transactions.delete(id); await refetch() }} describe={(e) => (e.amount < 0 ? 'You gave' : 'You got')} />
      )}
    </li>
  )
}

export default function Planning() {
  const { goals, people, error, refetch } = usePlanning()
  const { accounts } = useAccounts()
  const [modal, setModal] = useState(null)
  const open = (kind, details) => setModal({ kind, ...details })
  const props = { ...modal, onClose: () => setModal(null), onSaved: refetch }
  const owed = sumAmounts(people.map((p) => Math.max(0, p.balance)))
  const owing = sumAmounts(people.map((p) => Math.max(0, -p.balance)))

  return (
    <Layout>
      <div className="space-y-8">
        <h1 className="text-2xl lg:text-3xl font-bold text-app">Planning</h1>
        {error && <p role="alert" className="text-app-expense">Your plans couldn't be loaded: {error.message}</p>}

        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold text-app">Savings goals</h2>
            <button type="button" onClick={() => open('goal')} className={addClass}>+ Add Goal</button>
          </div>
          {goals.length === 0 && <p className={`${cardClass} text-sm text-app-muted`}>Saving for a trip, a phone or an emergency fund? Add a goal and track how close you are.</p>}
          <ul className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {goals.map((g) => <Goal key={g.id} goal={g} open={open} refetch={refetch} />)}
          </ul>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold text-app">Lend & borrow</h2>
            <button type="button" onClick={() => open('person')} className={addClass}>+ Add Person</button>
          </div>
          {people.length === 0 ? (
            <p className={`${cardClass} text-sm text-app-muted`}>Keep track of money you lend to friends or borrow from them. It isn't counted as income or spending.</p>
          ) : (
            <p className="text-sm text-app-muted">You are owed {formatCurrency(owed)} · You owe {formatCurrency(owing)}</p>
          )}
          <ul className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {people.map((p) => <Person key={p.id} person={p} open={open} refetch={refetch} />)}
          </ul>
        </section>
      </div>

      {modal?.kind === 'goal' && <GoalModal {...props} />}
      {modal?.kind === 'money' && <GoalMoneyModal {...props} />}
      {modal?.kind === 'person' && <PersonModal {...props} />}
      {modal?.kind === 'loan' && <LoanModal {...props} accounts={accounts.filter((a) => !a.closed && !a.foreign)} />}
    </Layout>
  )
}
