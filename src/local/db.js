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
]

export const VERSION = MIGRATIONS.length
export const STORES = ['accounts', 'categories', 'recurring', 'budgets', 'transactions', 'goals', 'goalEntries', 'people']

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

// Runs an action in one transaction. If any part fails, none of it is saved.
// The action may only wait for the database calls it is given.
export async function transact(stores, mode, action) {
  const db = await open()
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

let last = 0

// Ids sort by the time they were made, in the same style as ids from the server
export function newId() {
  last = Math.max(Date.now() * 256, last + 1) // room for 256 ids in each millisecond
  const time = Math.floor(last / 256)
  const hex = (n, length) => n.toString(16).padStart(length, '0')
  const random = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => hex(b, 2)).join('').slice(1)
  return hex(Math.floor(time / 1000), 8) + hex(time % 1000, 3) + hex(last % 256, 2) + random
}
