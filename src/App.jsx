import { lazy, Suspense, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigationType } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { isNative } from './services/platform'
import ProtectedRoute from './components/ProtectedRoute'
import Layout from './components/Layout'
import Skeleton from './components/Skeleton'
import LockScreen from './components/LockScreen'
import { useAutoLock, useLock } from './hooks/useLock'
import { amountsHidden, onPrivacyChange } from './utils/privacy'
import Login from './pages/Login'
import Signup from './pages/Signup'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'

// Loaded when first opened, so signing in doesn't download the charts
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Accounts = lazy(() => import('./pages/Accounts'))
const Planning = lazy(() => import('./pages/Planning'))
const Receipts = lazy(() => import('./pages/Receipts'))
const Invoices = lazy(() => import('./pages/Invoices'))
const Privacy = lazy(() => import('./pages/Privacy'))
const Import = lazy(() => import('./pages/Import'))
const Reports = lazy(() => import('./pages/Reports'))
const Settings = lazy(() => import('./pages/Settings'))

const NativeApp = isNative ? lazy(() => import('./native/NativeApp')) : null

function PageLoading() {
  const { user } = useAuth()
  if (user) return <Layout><Skeleton /></Layout>
  return (
    <div className="min-h-screen flex items-center justify-center bg-app" role="status" aria-label="Loading">
      <div className="w-10 h-10 border-2 border-[hsl(var(--color-primary))] border-t-transparent rounded-full animate-spin" />
    </div>
  )
}

function AppRoutes() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const how = useNavigationType()
  // A new page starts at the top. Going back returns to where the user was.
  const shownPath = useRef(pathname)
  useLayoutEffect(() => {
    if (shownPath.current === pathname) return
    shownPath.current = pathname
    if (how !== 'POP') window.scrollTo(0, 0)
  }, [pathname, how])
  const lock = useLock()
  const locked = Boolean(user?.local && lock.locked)
  useAutoLock(Boolean(user?.local && lock.enabled && !lock.locked))
  // Draws every screen again when amounts are hidden or shown
  useSyncExternalStore(onPrivacyChange, amountsHidden)

  if (locked) return <LockScreen />

  return (
    <Routes key={user?.id}>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/signup" element={user ? <Navigate to="/" replace /> : <Signup />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
      {user?.local && <Route path="/accounts" element={<Accounts />} />}
      {user?.local && <Route path="/planning" element={<Planning />} />}
      {user?.local && <Route path="/receipts" element={<Receipts />} />}
      {user?.local && <Route path="/invoices" element={<Invoices />} />}
      {user?.local && <Route path="/privacy" element={<Privacy />} />}
      {user?.local && <Route path="/import" element={<Import />} />}
      <Route path="/reports" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        {NativeApp && <Suspense><NativeApp /></Suspense>}
        <Suspense fallback={<PageLoading />}>
          <AppRoutes />
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  )
}
