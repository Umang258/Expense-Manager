import { useSyncExternalStore } from 'react'
import { api } from './api'
import { isOffline } from './connection'
import { deleteOutboxEntry, readOutbox, readOutboxEntry, writeOutboxEntry } from './deviceStore'

// Transactions added without internet wait here until the server has them. Each has
// an id made on the device. If a reply gets lost and it is sent again, the server
// recognises the id, so nothing is added twice.
const RETRY_EVERY = 30000

let userId = null
let entries = []
let sendingId = null
let syncing = null
const listeners = new Set()
const syncListeners = new Set()
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('outbox') : null

async function reload() {
  const saved = userId ? await readOutbox().catch(() => []) : []
  entries = saved.filter((e) => e.userId === userId).sort((a, b) => a.createdAt - b.createdAt)
  listeners.forEach((fn) => fn())
}

async function changed() {
  await reload()
  channel?.postMessage('changed')
}

function newId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
}

async function send() {
  await reload()
  for (const { clientId } of entries.filter((e) => !e.error)) {
    sendingId = clientId
    try {
      const entry = await readOutboxEntry(clientId) // it may have been edited in another tab
      if (!entry) continue
      try {
        await api.transactions.create({ ...entry.data, clientId })
        await deleteOutboxEntry(clientId)
      } catch (err) {
        const tryLater = err.offline || err.status === 401 || err.status === 429 || err.status >= 500
        if (tryLater || !err.status) break
        // The server refused it. Keep it, and show why, so the user can fix it.
        await writeOutboxEntry({ ...entry, error: err.message })
      }
    } finally {
      sendingId = null
    }
  }
  await changed()
}

// Sends what is waiting, then lets the screens load fresh data
export function sync() {
  if (!userId) return Promise.resolve()
  syncing ??= send()
    .catch((err) => console.error('Could not send saved transactions:', err.message))
    .finally(() => {
      syncing = null
      syncListeners.forEach((fn) => fn())
    })
  return syncing
}

export function onSync(fn) {
  syncListeners.add(fn)
  return () => syncListeners.delete(fn)
}

export async function startOutbox(id) {
  userId = id ?? null
  await reload()
  if (entries.some((e) => !e.error)) sync()
}

const syncIfNeeded = () => {
  if (navigator.onLine && (isOffline() || entries.some((e) => !e.error))) sync()
}
window.addEventListener('online', sync)
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && syncIfNeeded())
setInterval(syncIfNeeded, RETRY_EVERY)
channel?.addEventListener('message', reload)

export const useOutbox = () =>
  useSyncExternalStore((fn) => {
    listeners.add(fn)
    return () => listeners.delete(fn)
  }, () => entries)

// Saves to the server, or on this device if the server can't be reached
export async function createTransaction(data) {
  const clientId = newId()
  const owner = userId
  try {
    await api.transactions.create({ ...data, clientId })
  } catch (err) {
    if (!err.offline) throw err
    await writeOutboxEntry({ clientId, userId: owner, data, createdAt: Date.now() }).catch(() => {
      throw new Error("You're offline, and this browser can't save data on the device.")
    })
    navigator.storage?.persist?.().catch(() => {}) // ask the browser not to clear it
    await changed()
  }
}

async function changeWaiting(clientId, action) {
  if (sendingId === clientId) throw new Error('This is being sent right now. Please try again in a moment.')
  await action(await readOutboxEntry(clientId))
  await changed()
}

export async function updateTransaction(transaction, data) {
  if (!transaction.waiting) return api.transactions.update(transaction.id, data)
  await changeWaiting(transaction.clientId, (entry) => {
    if (!entry) throw new Error('This was just sent. Please close this and edit it again.')
    return writeOutboxEntry({ ...entry, data, error: undefined })
  })
  if (!isOffline()) sync()
}

export function deleteTransaction(transaction) {
  if (!transaction.waiting) return api.transactions.delete(transaction.id)
  return changeWaiting(transaction.clientId, () => deleteOutboxEntry(transaction.clientId))
}

// Puts waiting transactions in the list with the others, newest first
export function withWaiting(transactions, waiting) {
  if (waiting.length === 0) return transactions
  const known = new Set(transactions.map((t) => t.clientId).filter(Boolean))
  const extra = waiting
    .filter((e) => !known.has(e.clientId))
    .map((e) => ({ ...e.data, id: e.clientId, clientId: e.clientId, waiting: true, error: e.error }))
  const day = (t) => String(t.date).slice(0, 10)
  return [...extra, ...transactions].sort((a, b) => day(b).localeCompare(day(a)))
}
