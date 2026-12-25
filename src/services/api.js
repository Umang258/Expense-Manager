import { setReachable } from './connection'
import { readCache, writeCache } from './deviceStore'
import { isLocal } from './mode'
import { localApi } from '../local/api'

const API_BASE = import.meta.env.VITE_API_URL || '/api'

function getToken() {
  return localStorage.getItem('token')
}

function headers(includeAuth = true) {
  const h = { 'Content-Type': 'application/json' }
  if (includeAuth && getToken()) {
    h.Authorization = `Bearer ${getToken()}`
  }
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
  const sentToken = options.auth !== false ? getToken() : null
  const reading = !options.method && sentToken
  const cacheKey = `${currentUserId()}:${path}`

  let res, data
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: { ...headers(options.auth !== false), ...options.headers },
      signal: AbortSignal.timeout(TIMEOUT),
    })
    data = await res.text()
  } catch {
    // No answer from the server. Show the last known data if there is any.
    setReachable(false)
    const cached = reading ? await readCache(cacheKey).catch(() => undefined) : undefined
    if (cached !== undefined && sentToken === getToken()) return cached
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
  // Session expired. Ignore late replies to requests sent with an older token.
  if (res.status === 401 && sentToken && sentToken === getToken()) {
    window.dispatchEvent(new Event('auth:expired'))
  }
  if (!res.ok) {
    const error = new Error(data.error || `Request failed: ${res.status}`)
    error.status = res.status
    throw error
  }
  // Don't store it if the user has signed out in the meantime
  if (reading && sentToken === getToken()) writeCache(cacheKey, data).catch(() => {})
  return data
}

const onlineApi = {
  reminders: {
    get: () => request('/reminders'),
    save: (enabled, timeZone) => request('/reminders', { method: 'PUT', body: JSON.stringify({ enabled, timeZone }) }),
  },
  auth: {
    login: (email, password) =>
      request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
        auth: false,
      }),
    signup: (email, password, name = '') =>
      request('/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ email, password, name }),
        auth: false,
      }),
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
