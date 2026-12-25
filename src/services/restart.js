// Makes the app look for payments that are due, instead of waiting until tomorrow
export function recheckRecurring() {
  Object.keys(localStorage).filter((k) => k.startsWith('recurringRun:local')).forEach((k) => localStorage.removeItem(k))
}

// Opens the app again after all records were replaced
export function restart() {
  for (const key of ['profile', 'remindersSeen', 'notified', 'plannedReminders']) localStorage.removeItem(key)
  recheckRecurring()
  window.location.assign('/')
}
