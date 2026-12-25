import {
  getProfile, getReceipt, MAIN_PROFILE, newId, profileOf, putReceipt, receiptIds, removeReceipts, STORES, transact, transactAll,
} from './db.js'
import { getMainCurrency, setMainCurrency } from '../utils/currencies.js'
import { fail, find, readCurrency, readRate, text } from './shared.js'

export const PROFILE_KINDS = ['personal', 'business', 'family', 'freelance']

export const profiles = {
  list: () =>
    transactAll(['profiles'], 'readonly', async (db) => {
      const saved = (await db.getAll('profiles')).map(({ id, name, kind }) => ({ id, name, kind }))
      const main = saved.find((p) => p.id === MAIN_PROFILE) ?? { id: MAIN_PROFILE, name: 'Personal', kind: 'personal' }
      return [main, ...saved.filter((p) => p.id !== MAIN_PROFILE).sort((a, b) => (a.id < b.id ? -1 : 1))]
    }),

  save: async (id, data) => {
    const others = (await profiles.list()).filter((p) => p.id !== id)
    const name = text(data.name) || fail('Name is required')
    if (others.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail(`You already have a profile called "${name}"`)
    const profile = { id: id ?? newId(), name, kind: PROFILE_KINDS.includes(data.kind) ? data.kind : 'personal' }
    await transactAll(['profiles'], 'readwrite', async (db) => db.put('profiles', { ...(await db.get('profiles', profile.id)), ...profile }))
    return profile.id
  },

  // What the open profile uses for money and invoices
  settings: () =>
    transact(['profiles'], 'readonly', async (db) => {
      const { rates = {}, business = { name: '', details: '' } } = await db.profile()
      return { currency: getMainCurrency(), rates, business }
    }),

  setRate: (code, rate) =>
    transact(['profiles'], 'readwrite', async (db) => {
      const profile = await db.profile()
      await db.saveProfile({ ...profile, rates: { ...profile.rates, [readCurrency(code)]: readRate(rate) } })
    }),

  setBusiness: ({ name, details }) =>
    transact(['profiles'], 'readwrite', async (db) => db.saveProfile({ ...(await db.profile()), business: { name: text(name), details: text(details) } })),

  // Only for a profile without any amounts, because they would all need converting
  setCurrency: async (code) => {
    const currency = readCurrency(code)
    const stores = ['transactions', 'budgets', 'goals', 'people', 'recurring', 'invoices']
    await transact([...stores, 'accounts', 'profiles'], 'readwrite', async (db) => {
      const used = (await db.getAll('accounts')).some((a) => a.currency || a.openingMinor || a.limitMinor)
      for (const store of stores) if (used || (await db.getAll(store)).length > 0) fail('The currency can only be changed before you add any amounts. Add a new profile to use another currency.')
      await db.saveProfile({ ...(await db.profile()), currency, rates: {} })
    })
    setMainCurrency(currency)
  },

  // Deletes the profile with all of its records and photos
  delete: async (id) => {
    if (id === MAIN_PROFILE) fail('The first profile cannot be deleted')
    if (id === getProfile()) fail('Switch to another profile first')
    const photos = await transactAll(STORES, 'readwrite', async (db) => {
      const found = []
      for (const store of STORES) {
        for (const record of await db.getAll(store)) {
          if (store === 'profiles' ? record.id !== id : profileOf(record) !== id) continue
          if (record.receiptId) found.push(record.receiptId)
          await db.remove(store, record.id)
        }
      }
      return found
    })
    await removeReceipts(photos)
  },
}

// Places you use often. Picking one fills in the merchant, location and category.
export const places = {
  list: () =>
    transact(['places'], 'readonly', async (db) =>
      (await db.getAll('places')).sort((a, b) => Boolean(b.favorite) - Boolean(a.favorite) || a.name.localeCompare(b.name))
    ),

  save: (id, data) =>
    transact(['places'], 'readwrite', async (db) => {
      const current = id ? await find(db, 'places', id, 'Place') : { id: newId(), favorite: false }
      const name = text(data.name) || fail('Name is required')
      const location = text(data.location)
      const same = (p) => p.name.toLowerCase() === name.toLowerCase() && p.location.toLowerCase() === location.toLowerCase()
      if ((await db.getAll('places')).some((p) => p.id !== current.id && same(p))) fail('You already saved this place')
      await db.put('places', { ...current, name, location, categoryId: data.categoryId || null, favorite: Boolean(data.favorite ?? current.favorite) })
    }),

  delete: (id) => transact(['places'], 'readwrite', (db) => db.remove('places', id)),
}

const DAY = 86400

export const receipts = {
  // Saves a photo and returns its id, to be stored on a transaction
  add: async (blob) => {
    const id = newId()
    await putReceipt({ id, type: blob.type, data: await blob.arrayBuffer() })
    return id
  },

  get: async (id) => {
    const receipt = await getReceipt(id)
    return receipt ? new Blob([receipt.data], { type: receipt.type }) : null
  },

  // Removes photos whose transaction was never saved. Ids start with the time in seconds.
  // Photos from the last day are left alone, because their form may still be open.
  sweep: async () => {
    const used = new Set(await transactAll(['transactions'], 'readonly', async (db) => (await db.getAll('transactions')).map((t) => t.receiptId)))
    const old = (id) => parseInt(id.slice(0, 8), 16) < Date.now() / 1000 - DAY
    await removeReceipts((await receiptIds()).filter((id) => !used.has(id) && old(id)))
  },
}
