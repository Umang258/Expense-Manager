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
  green: { label: 'Green', color: 'hsl(152 76% 27%)' },
  blue: { label: 'Blue', color: 'hsl(221 83% 53%)' },
  violet: { label: 'Violet', color: 'hsl(262 83% 58%)' },
  teal: { label: 'Teal', color: 'hsl(180 80% 25%)' },
  orange: { label: 'Orange', color: 'hsl(21 90% 38%)' },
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

// "155 18% 96%" to "#f3f7f5", for the phone's own bars
function toHex(hsl) {
  const [h, s, l] = hsl.match(/[\d.]+/g).map(Number)
  const channel = (n) => {
    const k = (n + h / 30) % 12
    const value = l / 100 - (s / 100) * Math.min(l / 100, 1 - l / 100) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(value * 255).toString(16).padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}

function applyTheme() {
  const accent = getAccent()
  for (const name of Object.keys(ACCENTS)) document.documentElement.classList.toggle(`theme-${name}`, name === accent)
  const theme = getTheme()
  const dark = theme === 'dark' || (theme === 'system' && systemDark.matches)
  document.documentElement.classList.toggle('dark', dark)
  const color = toHex(getComputedStyle(document.documentElement).getPropertyValue('--color-bg'))
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color)
  if (isNative) import('../native/device').then((d) => d.setBars(dark, color))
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
