import { setReachable } from './connection'
import { readCache, writeCache } from './deviceStore'
import { isLocal } from './mode'
import { localApi } from '../local/api'

const API_BASE = import.meta.env.VITE_API_URL || '/api'

// The sign-in is in a cookie that scripts can't read, and that the browser sends by itself.
// The saved user tells one sign-in from the next.
const getSession = () => localStorage.getItem('user')

// Versions from before December 2026 kept the sign-in here. See keepSignedIn below.
const OLD_TOKEN = 'token'
const SIGN_OUT = 'signOutWaiting'

function headers(includeAuth = true) {
  const h = { 'Content-Type': 'application/json' }
  const old = localStorage.getItem(OLD_TOKEN)
  if (includeAuth && old) h.Authorization = `Bearer ${old}`
  return h
}

const TIMEOUT = 20000

function currentUserId() {
  try {
    return JSON.parse(localStorage.getItem('user'))?.id
  } catch {
    return null
  }
}

async function request(path, options = {}) {
  const session = options.auth !== false ? getSession() : null
  const reading = !options.method && session
  const cacheKey = `${currentUserId()}:${path}`

  let res, data
  try {
    res = await fetch(`${API_BASE}${path}`, {
      credentials: 'include',
      ...options,
      headers: { ...headers(options.auth !== false), ...options.headers },
      signal: AbortSignal.timeout(TIMEOUT),
    })
    data = await res.text()
  } catch {
    // No answer from the server. Show the last known data if there is any.
    setReachable(false)
    const cached = reading ? await readCache(cacheKey).catch(() => undefined) : undefined
    if (cached !== undefined && session === getSession()) return cached
    const error = new Error('No internet connection. Please try again when you are back online.')
    error.offline = true
    throw error
  }
  setReachable(true)

  try {
    data = JSON.parse(data)
  } catch {
    data = {}
  }
  // Session expired. Ignore late replies to requests sent before signing in again.
  if (res.status === 401 && session && session === getSession()) {
    window.dispatchEvent(new Event('auth:expired'))
  }
  if (!res.ok) {
    const error = new Error(data.error || `Request failed: ${res.status}`)
    error.status = res.status
    throw error
  }
  // Don't store it if the user has signed out in the meantime
  if (reading && session === getSession()) writeCache(cacheKey, data).catch(() => {})
  return data
}

let signingOut = null
// Only the server can remove the cookie. Without internet, this is done the next time.
function finishSignOut() {
  if (!localStorage.getItem(SIGN_OUT)) return Promise.resolve()
  signingOut ??= request('/auth/logout', { method: 'POST', auth: false })
    .then(() => localStorage.removeItem(SIGN_OUT))
    .catch(() => {})
    .finally(() => {
      signingOut = null
    })
  return signingOut
}
window.addEventListener('online', finishSignOut)

async function signIn(path, details) {
  await finishSignOut() // or it could end the new sign-in
  const { user } = await request(path, { method: 'POST', body: JSON.stringify(details), auth: false })
  localStorage.removeItem(SIGN_OUT)
  localStorage.removeItem(OLD_TOKEN)
  return user
}

// Moves the sign-in of an earlier version into the cookie. Called when the app opens.
export async function keepSignedIn() {
  finishSignOut()
  const old = localStorage.getItem(OLD_TOKEN)
  if (!old || !getSession()) return
  await request('/auth/session', { method: 'POST' }).then(
    () => localStorage.getItem(OLD_TOKEN) === old && localStorage.removeItem(OLD_TOKEN),
    () => {} // tried again next time
  )
}

const onlineApi = {
  reminders: {
    get: () => request('/reminders'),
    save: (enabled, timeZone) => request('/reminders', { method: 'PUT', body: JSON.stringify({ enabled, timeZone }) }),
  },
  auth: {
    login: (email, password) => signIn('/auth/login', { email, password }),
    signup: (email, password, name = '') => signIn('/auth/signup', { email, password, name }),
    logout: () => {
      localStorage.setItem(SIGN_OUT, '1')
      return finishSignOut()
    },
    forgotPassword: (email) =>
      request('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
        auth: false,
      }),
    resetPassword: (token, newPassword) =>
      request('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
        auth: false,
      }),
  },
  categories: {
    list: (type) => request(`/categories${type ? `?type=${type}` : ''}`),
    create: (name, type) =>
      request('/categories', {
        method: 'POST',
        body: JSON.stringify({ name, type }),
      }),
    update: (id, name) =>
      request(`/categories/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ name }),
      }),
    delete: (id) =>
      request(`/categories/${id}`, {
        method: 'DELETE',
      }),
  },
  transactions: {
    list: (params = {}) => {
      const q = new URLSearchParams(params).toString()
      return request(`/transactions${q ? `?${q}` : ''}`)
    },
    create: (data) =>
      request('/transactions', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id, data) =>
      request(`/transactions/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    delete: (id) =>
      request(`/transactions/${id}`, {
        method: 'DELETE',
      }),
  },
  seed: {
    run: () =>
      request('/seed', {
        method: 'POST',
      }),
  },
  recurring: {
    list: () => request('/recurring'),
    create: (data) =>
      request('/recurring', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id, data) =>
      request(`/recurring/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    delete: (id) =>
      request(`/recurring/${id}`, {
        method: 'DELETE',
      }),
    run: (today) =>
      request('/recurring/run', {
        method: 'POST',
        body: JSON.stringify({ today }),
      }),
  },
  budgets: {
    list: (year, month) => request(`/budgets?${new URLSearchParams({ year, month })}`),
    create: (data) =>
      request('/budgets', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    delete: (id) =>
      request(`/budgets/${id}`, {
        method: 'DELETE',
      }),
    alerts: (year, month) => request(`/budgets/alerts?${new URLSearchParams({ year, month })}`),
  },
}

// The rest of the app uses this without knowing where the records are kept
export const api = new Proxy(onlineApi, {
  get: (online, group) => (isLocal() && localApi[group]) || online[group],
})
