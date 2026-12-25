import { createContext, useContext, useEffect, useState } from 'react'
import { api } from '../services/api'
import { setUp } from '../local/api'
import { getLockState, lockNow, refreshLock } from '../local/lock'
import { isLocal, setLocal } from '../services/mode'
import { clearCache } from '../services/deviceStore'
import { startOutbox } from '../services/outbox'

const AuthContext = createContext(null)

// Stands in for the user when the app is used without an account
const DEVICE_USER = { id: 'local', local: true, name: 'This device' }

function loadSavedUser() {
  if (isLocal()) return DEVICE_USER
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

  // Keeps records on this device from now on, without an account
  const startOnDevice = async () => {
    await refreshLock()
    if (!getLockState().locked) await setUp()
    navigator.storage?.persist?.().catch(() => {}) // ask the browser not to clear it
    logout()
    setLocal(true)
    setUser(DEVICE_USER)
  }

  // Records kept on this device are not deleted by this
  const logout = () => {
    setLocal(false)
    lockNow()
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

  const value = { user, signup, login, logout, startOnDevice }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
