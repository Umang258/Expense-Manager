import { useEffect } from 'react'
import { App } from '@capacitor/app'
import { useNavigate } from 'react-router-dom'
import { onLockChange } from '../local/lock'
import { onPrivacyChange } from '../utils/privacy'
import { onReminderTap, planReminders } from './reminders'
import { backUpIfDue } from './autoBackup'
import { updateWidgets } from './widgets'

// Connects the Android app to the back button, reminders and widgets. Shows nothing.
export default function NativeApp() {
  const navigate = useNavigate()

  useEffect(() => {
    const listeners = [
      App.addListener('backButton', ({ canGoBack }) => {
        if (document.querySelector('[role="dialog"]')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
        else if (canGoBack && window.location.pathname !== '/') navigate(-1)
        else App.minimizeApp()
      }),
      onReminderTap((to) => navigate(to)),
      App.addListener('pause', planReminders),
      // From a widget
      App.addListener('appUrlOpen', ({ url }) => url.startsWith('expense-manager://add') && navigate('/', { state: { quickAdd: true } })),
    ]
    planReminders()
    return () => {
      listeners.forEach((l) => l.then((handle) => handle.remove()))
    }
  }, [navigate])

  useEffect(() => {
    // Also when coming back, because the user may just have added a widget
    const listeners = ['pause', 'resume'].map((name) => App.addListener(name, () => { updateWidgets(); backUpIfDue() }))
    const stop = [onLockChange(updateWidgets), onLockChange(backUpIfDue), onPrivacyChange(updateWidgets)]
    updateWidgets()
    backUpIfDue()
    return () => {
      stop.forEach((fn) => fn())
      listeners.forEach((l) => l.then((handle) => handle.remove()))
    }
  }, [])

  return null
}
