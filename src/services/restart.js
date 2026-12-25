// Opens the app again after all records were replaced
export function restart() {
  localStorage.removeItem('profile')
  Object.keys(localStorage).filter((k) => k.startsWith('recurringRun:local')).forEach((k) => localStorage.removeItem(k))
  window.location.assign('/')
}
