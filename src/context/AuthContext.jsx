import { createContext, useContext, useEffect, useState } from 'react'
import { api } from '../services/api'
import { clearCache } from '../services/deviceStore'
import { startOutbox } from '../services/outbox'

const AuthContext = createContext(null)

function loadSavedUser() {
  const saved = localStorage.getItem('user')
  if (!localStorage.getItem('token') || !saved) return null
  try {
    return JSON.parse(saved)
  } catch {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    return null
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(loadSavedUser)

  const signup = async (email, password, displayName) => {
    const { user: u, token } = await api.auth.signup(email, password, displayName)
    localStorage.setItem('token', token)
    localStorage.setItem('user', JSON.stringify(u))
    setUser(u)
    return u
  }

  const login = async (email, password) => {
    const { user: u, token } = await api.auth.login(email, password)
    localStorage.setItem('token', token)
    localStorage.setItem('user', JSON.stringify(u))
    setUser(u)
    return u
  }

  const logout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    // Transactions not sent yet are kept, and are sent when this user signs in again
    clearCache().catch(() => {})
    setUser(null)
  }

  useEffect(() => {
    window.addEventListener('auth:expired', logout)
    return () => window.removeEventListener('auth:expired', logout)
  }, [])

  useEffect(() => {
    startOutbox(user?.id)
  }, [user?.id])

  const value = { user, signup, login, logout }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
