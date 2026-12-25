import { DEFAULT_CURRENCY } from '../utils/currencies.js'
import { MAIN_PROFILE, profileOf } from './db.js'

const same = (a, b) => (a ?? '').toLowerCase() === (b ?? '').toLowerCase()

// Adds the records of a backup to the ones on this device. A record that is on both keeps
// the device's version. Accounts, categories, people and places with the same name become
// one. Returns the new data, without changing what it was given.
export function mergeRecords(mine, theirs) {
  const data = Object.fromEntries(Object.entries(mine).map(([store, list]) => [store, [...list]]))
  const has = (store, id) => data[store].some((r) => r.id === id)
  const replace = (store, record) => (data[store] = data[store].map((r) => (r.id === record.id ? record : r)))
  const near = (store, item) => data[store].filter((r) => profileOf(r) === profileOf(item))

  // A different name, if another record in the same profile has it already
  const unique = (list, field, value) => {
    let name = value
    for (let n = 2; list.some((r) => same(r[field], name)); n++) name = `${value} (${n})`
    return name
  }

  for (const id of new Set([MAIN_PROFILE, ...theirs.profiles.map((p) => p.id)])) {
    const [here, there] = [data, theirs].map((d) => d.profiles.find((p) => p.id === id))
    if (id !== MAIN_PROFILE && !here) {
      data.profiles.push({ ...there, name: unique(data.profiles, 'name', there.name) })
      continue
    }
    if ((here?.currency ?? DEFAULT_CURRENCY) !== (there?.currency ?? DEFAULT_CURRENCY)) {
      throw new Error('This backup uses another main currency, so it can only replace what is on this device.')
    }
    if (!there) continue
    if (!here) data.profiles.push(there)
    else replace('profiles', { ...here, rates: { ...there.rates, ...here.rates }, ...(there.business && !here.business && { business: there.business }) })
  }

  const newIds = new Map()
  const idOf = (id) => newIds.get(id) ?? id
  // match: finds the record on this device that is the same thing. join: combines both
  const add = (store, match = () => false, { change = (x) => x, join } = {}) => {
    for (const original of theirs[store]) {
      if (has(store, original.id)) continue
      const item = { ...original }
      for (const field of ['accountId', 'toAccountId', 'categoryId', 'personId', 'goalId']) if (item[field]) item[field] = idOf(item[field])
      const found = near(store, item).find((r) => match(r, item))
      if (found) {
        newIds.set(item.id, found.id)
        if (join) replace(store, join(found, item))
      } else data[store].push(change(item, near(store, item)))
    }
  }

  // With two different opening balances it isn't clear which is right, so both are kept
  const opening = {
    match: (r, i) => same(r.name, i.name) && r.type === i.type && r.currency === i.currency && (r.openingMinor === i.openingMinor || !r.openingMinor || !i.openingMinor),
    options: { join: (r, i) => ({ ...r, openingMinor: r.openingMinor || i.openingMinor }), change: (i, list) => ({ ...i, name: unique(list, 'name', i.name) }) },
  }
  add('accounts', opening.match, opening.options)
  add('people', opening.match, opening.options)
  add('categories', (r, i) => r.type === i.type && same(r.name, i.name), {
    change: (i, list) => (i.isDefault && list.some((c) => c.type === i.type && c.isDefault) ? { ...i, isDefault: false } : i),
  })
  add('places', (r, i) => same(r.name, i.name) && same(r.location, i.location))
  add('goals')
  add('goalEntries')

  // The id of a budget is made from its category and month
  for (const b of theirs.budgets) {
    const categoryId = b.categoryId && idOf(b.categoryId)
    const id = b.categoryId ? b.id.replace(b.categoryId, categoryId) : b.id
    if (!has('budgets', id)) data.budgets.push({ ...b, id, categoryId })
  }

  // Counts what either side has added already, so no payment is added twice
  for (const r of theirs.recurring) {
    const here = data.recurring.find((x) => x.id === r.id)
    if (here && r.added > here.added) replace('recurring', { ...here, added: r.added })
  }
  add('recurring')

  const keys = new Set(mine.transactions.map((t) => t.recurringKey).filter(Boolean))
  // The device's version of an invoice also decides which payment belongs to it
  const otherPayments = new Set(theirs.invoices.filter((i) => mine.invoices.some((m) => m.id === i.id && m.transactionId !== i.transactionId)).map((i) => i.transactionId))
  const before = data.transactions.length
  theirs = { ...theirs, transactions: theirs.transactions.filter((t) => !keys.has(t.recurringKey) && !otherPayments.has(t.id)) }
  add('transactions')
  add('invoices', undefined, { change: (i, list) => ({ ...i, number: unique(list, 'number', i.number) }) })
  return { data, added: data.transactions.length - before }
}
