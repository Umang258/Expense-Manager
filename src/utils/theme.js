const KEY = 'theme'
const systemDark = window.matchMedia('(prefers-color-scheme: dark)')

// 'light', 'dark' or 'system'
export function getTheme() {
  const saved = localStorage.getItem(KEY)
  return saved === 'light' || saved === 'dark' ? saved : 'system'
}

function applyTheme() {
  const theme = getTheme()
  const dark = theme === 'dark' || (theme === 'system' && systemDark.matches)
  document.documentElement.classList.toggle('dark', dark)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1a1e27' : '#ffffff')
}

export function setTheme(theme) {
  localStorage.setItem(KEY, theme)
  applyTheme()
}

export function initTheme() {
  applyTheme()
  systemDark.addEventListener('change', applyTheme)
  // Keeps other open tabs in step
  window.addEventListener('storage', (e) => e.key === KEY && applyTheme())
}
