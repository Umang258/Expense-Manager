// A small wrapper around IndexedDB, the browser's storage for larger data.
//   cache:  the latest copy of data from the server, for viewing offline
//   outbox: transactions that have not reached the server yet
let opening = null

function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('expense-manager', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('cache')
      request.result.createObjectStore('outbox', { keyPath: 'clientId' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  }).catch((err) => {
    opening = null
    throw err
  })
  return opening
}

async function run(store, mode, action) {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode)
    const request = action(tx.objectStore(store))
    tx.oncomplete = () => resolve(request.result)
    tx.onerror = tx.onabort = () => reject(tx.error)
  })
}

export const readCache = (key) => run('cache', 'readonly', (s) => s.get(key))
export const writeCache = (key, value) => run('cache', 'readwrite', (s) => s.put(value, key))
export const clearCache = () => run('cache', 'readwrite', (s) => s.clear())

export const readOutbox = () => run('outbox', 'readonly', (s) => s.getAll())
export const readOutboxEntry = (id) => run('outbox', 'readonly', (s) => s.get(id))
export const writeOutboxEntry = (entry) => run('outbox', 'readwrite', (s) => s.put(entry))
export const deleteOutboxEntry = (id) => run('outbox', 'readwrite', (s) => s.delete(id))
