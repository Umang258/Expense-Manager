import { isNative } from '../services/platform'

const KEY = 'theme'
const systemDark = window.matchMedia('(prefers-color-scheme: dark)')

// 'light', 'dark' or 'system'
export function getTheme() {
  const saved = localStorage.getItem(KEY)
  return saved === 'light' || saved === 'dark' ? saved : 'system'
}

// The colours themselves are in styles/theme.css. index.html also sets the class.
export const ACCENTS = {
  green: { label: 'Green', color: 'hsl(142 76% 36%)' },
  blue: { label: 'Blue', color: 'hsl(221 83% 53%)' },
  violet: { label: 'Violet', color: 'hsl(262 83% 58%)' },
  teal: { label: 'Teal', color: 'hsl(180 80% 28%)' },
  orange: { label: 'Orange', color: 'hsl(21 90% 40%)' },
  rose: { label: 'Rose', color: 'hsl(343 80% 45%)' },
}
export function getAccent() {
  const saved = localStorage.getItem('accent')
  return Object.hasOwn(ACCENTS, saved ?? '') ? saved : 'green'
}
export function setAccent(name) {
  localStorage.setItem('accent', name)
  applyTheme()
}

function applyTheme() {
  const accent = getAccent()
  for (const name of Object.keys(ACCENTS)) document.documentElement.classList.toggle(`theme-${name}`, name === accent)
  const theme = getTheme()
  const dark = theme === 'dark' || (theme === 'system' && systemDark.matches)
  document.documentElement.classList.toggle('dark', dark)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1a1e27' : '#ffffff')
  if (isNative) import('../native/device').then((d) => d.setBars(dark, dark ? '#1a1e27' : '#ffffff'))
}

export function setTheme(theme) {
  localStorage.setItem(KEY, theme)
  applyTheme()
}

export function initTheme() {
  applyTheme()
  systemDark.addEventListener('change', applyTheme)
  // Keeps other open tabs in step
  window.addEventListener('storage', (e) => (e.key === KEY || e.key === 'accent') && applyTheme())
}
