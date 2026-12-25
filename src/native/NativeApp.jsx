import { useEffect } from 'react'
import { App } from '@capacitor/app'
import { useNavigate } from 'react-router-dom'
import { onLockChange } from '../local/lock'
import { onPrivacyChange } from '../utils/privacy'
import { onReminderTap, planReminders } from './reminders'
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
      // From a widget
      App.addListener('appUrlOpen', ({ url }) => url.startsWith('expense-manager://add') && navigate('/', { state: { quickAdd: true } })),
    ]
    const leaving = () => document.visibilityState === 'hidden' && planReminders()
    document.addEventListener('visibilitychange', leaving)
    planReminders()
    return () => {
      listeners.forEach((l) => l.then((handle) => handle.remove()))
      document.removeEventListener('visibilitychange', leaving)
    }
  }, [navigate])

  useEffect(() => {
    const leaving = () => document.visibilityState === 'hidden' && updateWidgets()
    document.addEventListener('visibilitychange', leaving)
    const stop = [onLockChange(updateWidgets), onPrivacyChange(updateWidgets)]
    updateWidgets()
    return () => {
      stop.forEach((fn) => fn())
      document.removeEventListener('visibilitychange', leaving)
    }
  }, [])

  return null
}
