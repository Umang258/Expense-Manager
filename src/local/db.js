// The on-device database. It is separate from the "expense-manager" database, which
// only holds temporary copies for people who use an online account.
const NAME = 'expense-manager-local'

// Each step upgrades the database by one version. Never edit a step once it has been
// released: add a new one, because devices that already ran it won't run it again.
const MIGRATIONS = [
  (db) => {
    db.createObjectStore('accounts', { keyPath: 'id' })
    db.createObjectStore('categories', { keyPath: 'id' })
    db.createObjectStore('recurring', { keyPath: 'id' })
    db.createObjectStore('budgets', { keyPath: 'id' })
    const transactions = db.createObjectStore('transactions', { keyPath: 'id' })
    // Stops the same recurring payment from being added twice
    transactions.createIndex('recurringKey', 'recurringKey', { unique: true })
  },
  (db) => {
    for (const store of ['goals', 'goalEntries', 'people']) db.createObjectStore(store, { keyPath: 'id' })
  },
  (db) => db.createObjectStore('vault', { keyPath: 'id' }), // see below
  (db) => {
    for (const store of ['profiles', 'places', 'receipts']) db.createObjectStore(store, { keyPath: 'id' })
  },
  (db) => db.createObjectStore('invoices', { keyPath: 'id' }),
  (db) => db.createObjectStore('device', { keyPath: 'id' }), // settings that never go into a backup
]

export const VERSION = MIGRATIONS.length
export const STORES = ['accounts', 'categories', 'recurring', 'budgets', 'transactions', 'goals', 'goalEntries', 'people', 'profiles', 'places', 'invoices']

let opening = null

function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, VERSION)
    request.onupgradeneeded = (event) => {
      for (const migrate of MIGRATIONS.slice(event.oldVersion)) migrate(request.result, request.transaction)
    }
    request.onblocked = () => reject(new Error('Please close other tabs of this app, then try again.'))
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      // Let a newer version of the app in another tab upgrade the database
      db.onversionchange = () => {
        db.close()
        opening = null
      }
      db.onclose = () => (opening = null)
      resolve(db)
    }
  }).catch((err) => {
    opening = null
    throw readable(err)
  })
  return opening
}

const done = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

function readable(error) {
  if (error?.name === 'QuotaExceededError') return new Error('This device is out of storage space. Nothing was changed.')
  if (error?.name === 'VersionError') return new Error('The app was updated in another tab. Reload this page.')
  return error
}

function inTransaction(db, stores, mode, action) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode)
    let result
    let failure
    tx.oncomplete = () => resolve(result)
    tx.onabort = () => reject(readable(failure ?? tx.error ?? new Error('The change could not be saved')))
    const call = (method) => (store, ...args) => done(tx.objectStore(store)[method](...args))
    const methods = { get: call('get'), getAll: call('getAll'), put: call('put'), remove: call('delete'), clear: call('clear') }
    Promise.resolve(action(methods)).then(
      (value) => (result = value),
      (err) => {
        failure = err
        try {
          tx.abort()
        } catch {
          reject(readable(err)) // it had already ended
        }
      }
    )
  })
}

// Encrypting can't happen inside a database transaction, so changes also take turns
// across tabs. Reads can run side by side.
let queue = Promise.resolve()
function takeTurn(mode, action) {
  if (globalThis.navigator?.locks) return navigator.locks.request('expense-manager-records', { mode: mode === 'readonly' ? 'shared' : 'exclusive' }, action)
  const turn = queue.then(action)
  queue = turn.catch(() => {})
  return turn
}

// ---- Profiles ----
// Every record belongs to one profile. Records from before profiles existed have no
// profileId and belong to the main one.

export const MAIN_PROFILE = 'main'
let profile = MAIN_PROFILE
export const setProfile = (id) => (profile = id || MAIN_PROFILE)
export const getProfile = () => profile
export const profileOf = (record) => record.profileId ?? MAIN_PROFILE

// Runs an action that can only see and change the records of the current profile
export function transact(stores, mode, action) {
  const id = profile
  const own = (record) => profileOf(record) === id
  return transactAll(stores, mode, (tx) => {
    const getAll = async (store) => (await tx.getAll(store)).filter(own)
    return action({
      getAll,
      get: async (store, key) => {
        const record = await tx.get(store, key)
        return record && own(record) ? record : undefined
      },
      put: (store, record) => tx.put(store, id === MAIN_PROFILE ? record : { ...record, profileId: id }),
      remove: tx.remove,
      // The profile's own record. It needs the profiles store.
      profile: async () => (await tx.get('profiles', id)) ?? { id, name: 'Personal', kind: 'personal' },
      saveProfile: (record) => tx.put('profiles', record),
      clear: async (store) => {
        for (const record of await getAll(store)) await tx.remove(store, record.id)
      },
    })
  })
}

// Runs an action on the records of all profiles as one step. If any part fails, none of
// it is saved. The action may only wait for the database calls it is given.
export function transactAll(stores, mode, action) {
  return takeTurn(mode, async () => {
    const db = await open()
    return (await readVault(db, 'lock')) ? inVault(db, stores, mode, action) : inTransaction(db, stores, mode, action)
  })
}

// ---- The vault: records while a PIN is set ----
// Each kind of record is kept as one encrypted block, and the normal stores are empty.
// The key is only ever in memory. "lock" holds copies of it that are themselves encrypted
// (see lock.js), and "revision" shows when another tab has changed something.

export class LockedError extends Error {
  constructor() {
    super('The records on this device are locked. Choose "Use without an account" to unlock them.')
  }
}

let key = null
let cache = { revision: null, stores: new Map() }

export function setVaultKey(newKey) {
  key = newKey
  cache = { revision: null, stores: new Map() }
}

export const hasVaultKey = () => key !== null

const readVault = (db, id) => inTransaction(db, ['vault'], 'readonly', (tx) => tx.get('vault', id))

// The name is checked when decrypting, so blocks can't be swapped with each other
const cipher = (iv, name) => ({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(name) })

async function encryptBlock(vaultKey, name, records) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  return { id: name, iv, data: await crypto.subtle.encrypt(cipher(iv, name), vaultKey, new TextEncoder().encode(JSON.stringify(records))) }
}

async function decryptBlock(vaultKey, block) {
  const json = await crypto.subtle.decrypt(cipher(block.iv, block.id), vaultKey, block.data).catch(() => {
    throw new Error('Your records could not be decrypted. Restore them from a backup file.')
  })
  return JSON.parse(new TextDecoder().decode(json))
}

// A kind of record added by an app update has no block yet
async function readBlock(db, vaultKey, name) {
  const block = await readVault(db, name)
  return block ? decryptBlock(vaultKey, block) : []
}

// Must run inside takeTurn, so that nothing changes between reading and saving
async function inVault(db, stores, mode, action) {
  if (!key) throw new LockedError()
  const vaultKey = key
  const revision = (await readVault(db, 'revision')).value
  if (cache.revision !== revision) cache = { revision, stores: new Map() }
  const current = cache
  for (const name of stores) {
    if (current.stores.has(name)) continue
    const records = await readBlock(db, vaultKey, name)
    current.stores.set(name, new Map(records.map((r) => [r.id, r])))
  }

  const changed = new Map()
  const read = (name) => changed.get(name) ?? current.stores.get(name)
  const edit = (name) => {
    if (mode === 'readonly') throw new Error('This action may only read')
    if (!changed.has(name)) changed.set(name, new Map(read(name)))
    return changed.get(name)
  }
  const result = await action({
    get: async (name, id) => read(name).get(id),
    getAll: async (name) => [...read(name).values()].sort((a, b) => (a.id < b.id ? -1 : 1)),
    put: async (name, record) => void edit(name).set(record.id, record),
    remove: async (name, id) => void edit(name).delete(id),
    clear: async (name) => edit(name).clear(),
  })
  if (changed.size === 0) return result

  // The same rule as the index in the normal store
  const keys = [...(changed.get('transactions')?.values() ?? [])].map((t) => t.recurringKey).filter(Boolean)
  if (new Set(keys).size !== keys.length) throw new Error('A recurring payment would be added twice')

  const blocks = await Promise.all([...changed].map(([name, records]) => encryptBlock(vaultKey, name, [...records.values()])))
  await inTransaction(db, ['vault'], 'readwrite', async (tx) => {
    for (const block of blocks) await tx.put('vault', block)
    await tx.put('vault', { id: 'revision', value: revision + 1 })
  })
  // Only now is it certain that the changes were saved
  if (cache === current) cache = { revision: revision + 1, stores: new Map([...current.stores, ...changed]) }
  return result
}

export const readLock = async () => readVault(await open(), 'lock')

export const writeLock = (lock) =>
  takeTurn('readwrite', async () => inTransaction(await open(), ['vault'], 'readwrite', (tx) => tx.put('vault', { ...lock, id: 'lock' })))

// Moves all records into the vault, in one step
export const fillVault = (vaultKey, lock) =>
  takeTurn('readwrite', async () => {
    const db = await open()
    if (await readVault(db, 'lock')) throw new Error('A PIN is already set')
    const blocks = []
    for (const name of STORES) {
      blocks.push(await encryptBlock(vaultKey, name, await inTransaction(db, [name], 'readonly', (tx) => tx.getAll(name))))
    }
    await inTransaction(db, ['vault', ...STORES], 'readwrite', async (tx) => {
      for (const block of blocks) await tx.put('vault', block)
      await tx.put('vault', { id: 'revision', value: 1 })
      await tx.put('vault', { ...lock, id: 'lock' })
      for (const name of STORES) await tx.clear(name)
    })
    setVaultKey(vaultKey)
  })

// Moves all records back to the normal stores
export const emptyVault = () =>
  takeTurn('readwrite', async () => {
    if (!key) throw new LockedError()
    const db = await open()
    const all = []
    for (const name of STORES) all.push([name, await readBlock(db, key, name)])
    await inTransaction(db, ['vault', ...STORES], 'readwrite', async (tx) => {
      for (const [name, records] of all) for (const record of records) await tx.put(name, record)
      await tx.clear('vault')
    })
    setVaultKey(null)
  })

// Works without the PIN, for someone who has forgotten it
export const eraseEverything = () =>
  takeTurn('readwrite', async () => {
    const stores = ['vault', 'receipts', 'device', ...STORES]
    await inTransaction(await open(), stores, 'readwrite', async (tx) => {
      for (const name of stores) await tx.clear(name)
    })
    setVaultKey(null)
  })

// Settings of this device only. They aren't encrypted, so nothing private may go here.
export const readDevice = async (id) => inTransaction(await open(), ['device'], 'readonly', (tx) => tx.get('device', id))
export const writeDevice = async (record) => inTransaction(await open(), ['device'], 'readwrite', (tx) => tx.put('device', record))
export const removeDevice = async (id) => inTransaction(await open(), ['device'], 'readwrite', (tx) => tx.remove('device', id))

// ---- Receipt photos ----
// Kept one by one instead of in the vault's blocks, because they are large. While a PIN is
// set each photo is encrypted with the same key, and has an iv.

const receiptCipher = (id, iv) => cipher(iv, `receipt:${id}`)

async function sealReceipt(receipt) {
  if (!key) throw new LockedError()
  const iv = crypto.getRandomValues(new Uint8Array(12))
  return { ...receipt, iv, data: await crypto.subtle.encrypt(receiptCipher(receipt.id, iv), key, receipt.data) }
}

async function openReceipt({ iv, ...receipt }) {
  if (!iv) return receipt
  if (!key) throw new LockedError()
  return { ...receipt, data: await crypto.subtle.decrypt(receiptCipher(receipt.id, iv), key, receipt.data) }
}

const readReceipt = (db, id) => inTransaction(db, ['receipts'], 'readonly', (tx) => tx.get('receipts', id))
const saveReceipt = (db, receipt) => inTransaction(db, ['receipts'], 'readwrite', (tx) => tx.put('receipts', receipt))

// receipt: { id, type, data } where data is an ArrayBuffer
export const putReceipt = (receipt) =>
  takeTurn('readwrite', async () => {
    const db = await open()
    await saveReceipt(db, (await readVault(db, 'lock')) ? await sealReceipt(receipt) : receipt)
  })

export const getReceipt = (id) =>
  takeTurn('readonly', async () => {
    const receipt = await readReceipt(await open(), id)
    return receipt && openReceipt(receipt)
  })

export const receiptIds = async () => {
  const db = await open()
  return done(db.transaction('receipts').objectStore('receipts').getAllKeys())
}

export const removeReceipts = async (ids) => {
  if (ids.length === 0) return
  await inTransaction(await open(), ['receipts'], 'readwrite', async (tx) => {
    for (const id of ids) await tx.remove('receipts', id)
  })
}

// Encrypts or decrypts every photo, one at a time to save memory. Can be repeated if the
// app was closed part way through.
export async function convertReceipts(encrypt) {
  for (const id of await receiptIds()) {
    await takeTurn('readwrite', async () => {
      const db = await open()
      const receipt = await readReceipt(db, id)
      if (!receipt || Boolean(receipt.iv) === encrypt) return
      await saveReceipt(db, await (encrypt ? sealReceipt : openReceipt)(receipt))
    })
  }
}

let last = 0

// Ids sort by the time they were made, in the same style as ids from the server
export function newId() {
  last = Math.max(Date.now() * 256, last + 1) // room for 256 ids in each millisecond
  const time = Math.floor(last / 256)
  const hex = (n, length) => n.toString(16).padStart(length, '0')
  const random = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => hex(b, 2)).join('').slice(1)
  return hex(Math.floor(time / 1000), 8) + hex(time % 1000, 3) + hex(last % 256, 2) + random
}
