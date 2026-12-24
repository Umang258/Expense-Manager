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

async function request(path, options = {}) {
  const sentToken = options.auth !== false ? getToken() : null
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { ...headers(options.auth !== false), ...options.headers },
  })
  const data = await res.json().catch(() => ({}))
  // Session expired. Ignore late replies to requests sent with an older token.
  if (res.status === 401 && sentToken && sentToken === getToken()) {
    window.dispatchEvent(new Event('auth:expired'))
  }
  if (!res.ok) throw new Error(data.error || `Request failed: ${res.status}`)
  return data
}

export const api = {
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
    list: (year, month) => {
      const params = new URLSearchParams()
      if (year) params.set('year', year)
      if (month) params.set('month', month)
      return request(`/budgets${params.toString() ? `?${params}` : ''}`)
    },
    create: (data) =>
      request('/budgets', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    delete: (id) =>
      request(`/budgets/${id}`, {
        method: 'DELETE',
      }),
    alerts: () => request('/budgets/alerts'),
  },
}
