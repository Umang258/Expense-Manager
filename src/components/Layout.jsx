import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import ConnectionBanner from './ConnectionBanner'
import { amountsHidden, toggleAmounts } from '../utils/privacy'
import { useOutbox } from '../services/outbox'

const navItems = [
  { path: '/', label: 'Dashboard', icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></svg>
  )},
  { path: '/accounts', label: 'Accounts', localOnly: true, icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" /></svg>
  )},
  { path: '/planning', label: 'Planning', localOnly: true, icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 21V5a2 2 0 012-2h6.5l1 1H20l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2" /></svg>
  )},
  { path: '/reports', label: 'Reports', icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
  )},
  { path: '/settings', label: 'Settings', icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
  )},
]

export default function Layout({ children }) {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const waiting = useOutbox()

  const handleLogout = () => {
    if (
      waiting.length > 0 &&
      !window.confirm("Some transactions haven't been sent yet. They'll stay on this device and be sent when you sign in here again. Log out?")
    ) {
      return
    }
    logout()
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-app print:bg-white">
      <header className="print:hidden sticky top-0 z-40 bg-app-elevated border-b border-app-light shadow-app">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-16">
            <Link
              to="/"
              className="font-bold text-base sm:text-lg leading-tight"
              style={{ color: 'hsl(var(--color-primary))' }}
            >
              Expense Manager
            </Link>
            <nav className="flex items-center gap-0.5 sm:gap-1">
              {navItems.filter((item) => !item.localOnly || user?.local).map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  aria-label={item.label}
                  className={`flex items-center gap-2 px-2.5 sm:px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    location.pathname === item.path
                      ? 'text-white'
                      : 'text-app-muted hover:text-app hover:bg-app-muted'
                  }`}
                  style={location.pathname === item.path ? { backgroundColor: 'hsl(var(--color-primary))' } : {}}
                >
                  {item.icon}
                  <span className="hidden lg:inline">{item.label}</span>
                </Link>
              ))}
              <button
                type="button"
                onClick={toggleAmounts}
                aria-pressed={amountsHidden()}
                aria-label="Hide amounts"
                title={amountsHidden() ? 'Show amounts' : 'Hide amounts'}
                className="px-2.5 sm:px-3 py-2.5 rounded-xl text-app-muted hover:text-app hover:bg-app-muted transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0zM2.46 12C3.73 7.94 7.52 5 12 5s8.27 2.94 9.54 7c-1.27 4.06-5.06 7-9.54 7s-8.27-2.94-9.54-7z" />
                  {amountsHidden() && <path strokeLinecap="round" strokeWidth={2} d="M4 4l16 16" />}
                </svg>
              </button>
              {!user?.local && <div className="ml-1 pl-1 sm:ml-2 sm:pl-2 border-l border-app-light">
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-2 px-2 sm:px-3 py-2.5 rounded-xl text-sm text-app-muted hover:text-app hover:bg-app-muted transition-colors"
                >
                  <span>Logout</span>
                  <span className="hidden sm:inline text-xs text-app-subtle truncate max-w-[120px]">({user?.email})</span>
                </button>
              </div>}
            </nav>
          </div>
        </div>
      </header>
      <ConnectionBanner />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 print:p-0 animate-in">{children}</main>
    </div>
  )
}
