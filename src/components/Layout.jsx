import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Brand from './Brand'
import ConnectionBanner from './ConnectionBanner'
import { amountsHidden, toggleAmounts } from '../utils/privacy'
import { useOutbox } from '../services/outbox'

const Icon = ({ paths, className = 'w-6 h-6' }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
    {paths.map((d) => <path key={d} d={d} />)}
  </svg>
)

const navItems = [
  { path: '/', label: 'Dashboard', paths: ['M4 11.5 12 4l8 7.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z'] },
  { path: '/accounts', label: 'Accounts', localOnly: true, paths: ['M4 7.5A2.5 2.5 0 0 1 6.500 5H17v3', 'M4 7.500V17a2.500 2.500 0 0 0 2.500 2.500H20V8H6', 'M16 13.750h.01'] },
  { path: '/planning', label: 'Planning', localOnly: true, paths: ['M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17z', 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M12 12h.01'] },
  { path: '/reports', label: 'Reports', paths: ['M5 20v-7', 'M12 20V4', 'M19 20v-10'] },
]
const SETTINGS = { path: '/settings', label: 'Settings', paths: ['M4 7h9', 'M17 7h3', 'M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', 'M4 17h3', 'M11 17h9', 'M9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'] }
const EYE = ['M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', 'M2.500 12C3.700 7.900 7.500 5 12 5s8.300 2.900 9.500 7c-1.200 4.100-5 7-9.500 7s-8.300-2.900-9.500-7z']
const LOG_OUT = ['M10 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h4', 'M15 8l4 4-4 4', 'M19 12H10']

export default function Layout({ children }) {
  const { user, logout } = useAuth()
  const { pathname } = useLocation()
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

  // The form is on the dashboard, which updates all its figures afterwards
  const add = () => navigate('/', { state: { add: 'expense' }, replace: pathname === '/' })

  const items = navItems.filter((item) => !item.localOnly || user?.local)
  const middle = items.length / 2
  const hidden = amountsHidden()
  const hideLabel = { 'aria-pressed': hidden, 'aria-label': 'Hide amounts', title: hidden ? 'Show amounts' : 'Hide amounts' }
  const eye = hidden ? [...EYE, 'M4 4l16 16'] : EYE
  const roundClass = 'w-11 h-11 flex items-center justify-center rounded-full transition-colors'

  const tab = ({ path, label, paths }) => (
    <Link key={path} to={path} aria-current={pathname === path ? 'page' : undefined} className={`flex-1 min-w-0 flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-[11px] font-medium ${pathname === path ? 'text-app-primary' : 'text-app-muted'}`}>
      <Icon paths={paths} />
      <span>{label}</span>
    </Link>
  )
  const sideClass = 'w-full flex items-center gap-3 px-3 h-11 rounded-xl text-sm font-medium transition-colors'

  return (
    <div className="min-h-screen bg-app print:bg-white">
      {/* Computers: a menu at the side */}
      <aside className="hidden lg:flex print:hidden fixed inset-y-0 left-0 w-60 flex-col gap-8 p-5 border-r border-app-light bg-app-elevated">
        <Link to="/" className="text-app"><Brand /></Link>
        <nav aria-label="Main" className="flex-1 space-y-1">
          {[...items, SETTINGS].map(({ path, label, paths }) => (
            <Link key={path} to={path} aria-current={pathname === path ? 'page' : undefined} className={`${sideClass} ${pathname === path ? 'bg-app-primary-light text-app-primary' : 'text-app-muted hover:text-app hover:bg-app-muted'}`}>
              <Icon paths={paths} className="w-5 h-5" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="space-y-1">
          <button type="button" onClick={toggleAmounts} {...hideLabel} className={`${sideClass} text-app-muted hover:text-app hover:bg-app-muted`}>
            <Icon paths={eye} className="w-5 h-5" />
            {hidden ? 'Show amounts' : 'Hide amounts'}
          </button>
          {!user?.local && (
            <button type="button" onClick={handleLogout} className={`${sideClass} text-app-muted hover:text-app hover:bg-app-muted`}>
              <Icon paths={LOG_OUT} className="w-5 h-5" />
              <span>Logout</span>
              <span className="flex-1 min-w-0 truncate text-left text-xs text-app-subtle">{user?.email}</span>
            </button>
          )}
        </div>
      </aside>

      {/* Phones and tablets: a bar at the top, and tabs at the bottom */}
      <header className="lg:hidden print:hidden sticky top-0 z-40 bg-app">
        <div className="flex items-center h-14 px-4 sm:px-6">
          <div className="flex-1"><Link to="/" className="block w-fit text-app"><Brand /></Link></div>
          <button type="button" onClick={toggleAmounts} {...hideLabel} className={`${roundClass} text-app-muted hover:bg-app-muted`}><Icon paths={eye} /></button>
          <Link to="/settings" aria-label="Settings" aria-current={pathname === '/settings' ? 'page' : undefined} className={`${roundClass} ${pathname === '/settings' ? 'text-app-primary bg-app-primary-light' : 'text-app-muted hover:bg-app-muted'}`}><Icon paths={SETTINGS.paths} /></Link>
          {!user?.local && <button type="button" onClick={handleLogout} aria-label="Logout" title="Logout" className={`${roundClass} text-app-muted hover:bg-app-muted`}><Icon paths={LOG_OUT} /></button>}
        </div>
      </header>

      <div className="lg:pl-60 print:p-0">
        <ConnectionBanner />
        <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-28 lg:py-8 print:p-0 animate-in">{children}</main>
      </div>

      {/* Leaves room to type when the keyboard is open */}
      <nav aria-label="Main" className="lg:hidden print:hidden [@media(max-height:480px)]:hidden fixed inset-x-0 bottom-0 z-40 bg-app-elevated border-t border-app-light pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-lg mx-auto flex items-start px-2">
          {items.slice(0, middle).map(tab)}
          <div className="flex-1 flex justify-center">
            <button type="button" onClick={add} aria-label="Add expense" className="-mt-5 w-14 h-14 rounded-full flex items-center justify-center text-white bg-app-primary shadow-app-lg active:scale-95 transition-transform">
              <Icon paths={['M12 5v14', 'M5 12h14']} className="w-7 h-7" />
            </button>
          </div>
          {items.slice(middle).map(tab)}
        </div>
      </nav>
    </div>
  )
}
