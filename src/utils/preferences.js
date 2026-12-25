// Choices about how the app looks and behaves. They hold no financial details, so they
// are kept outside the database, where they can be used before it is unlocked.

export const PREFERENCE_KEYS = ['theme', 'accent', 'startPage', 'dashboard', 'reminders', 'backupEvery', 'autoLockMinutes']
const storage = () => globalThis.localStorage

export function readJson(key, fallback) {
  try {
    return JSON.parse(storage().getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}
export const writeJson = (key, value) => storage().setItem(key, JSON.stringify(value))

// For backups
export const readPreferences = () =>
  Object.fromEntries(PREFERENCE_KEYS.map((k) => [k, storage()?.getItem(k)]).filter(([, v]) => typeof v === 'string'))

export function restorePreferences(preferences = {}) {
  for (const k of PREFERENCE_KEYS) if (typeof preferences[k] === 'string') storage()?.setItem(k, preferences[k])
}

export const START_PAGES = { '/': 'Dashboard', '/accounts': 'Accounts', '/planning': 'Planning', '/reports': 'Reports', '/receipts': 'Receipts', '/invoices': 'Invoices' }
export function getStartPage() {
  const page = storage().getItem('startPage')
  return Object.hasOwn(START_PAGES, page ?? '') ? page : '/'
}

export const DASHBOARD_SECTIONS = {
  quickAdd: 'Quick add', safeToSpend: 'Safe to spend', alerts: 'Reminders and alerts', totals: 'Balance and totals', spending: 'Spending this month',
  insights: 'Insights', upcoming: 'Upcoming payments', budgets: 'Budget progress', goals: 'Savings goals', chart: 'Last 6 months', transactions: 'Transactions',
}

// Returns [{ id, hidden }] in the chosen order. Sections added by an update come last.
export function getDashboard() {
  const saved = readJson('dashboard', [])
  const known = (Array.isArray(saved) ? saved : []).filter((s, i, all) => Object.hasOwn(DASHBOARD_SECTIONS, s?.id ?? '') && all.findIndex((x) => x?.id === s.id) === i)
  const missing = Object.keys(DASHBOARD_SECTIONS).filter((id) => !known.some((s) => s.id === id))
  return [...known, ...missing.map((id) => ({ id, hidden: false }))]
}

export const BACKUP_SCHEDULES = { never: 'Never', daily: 'Every day', weekly: 'Every week', monthly: 'Every month' }
const DAYS = { daily: 1, weekly: 7, monthly: 30 }
export const getBackupSchedule = () => {
  const saved = storage().getItem('backupEvery')
  return Object.hasOwn(BACKUP_SCHEDULES, saved ?? '') ? saved : 'monthly'
}

// last and today are yyyy-MM-dd
export function isBackupDue(schedule, last, today) {
  if (!DAYS[schedule]) return false
  return !last || (Date.parse(today) - Date.parse(last)) / 86400000 >= DAYS[schedule]
}
