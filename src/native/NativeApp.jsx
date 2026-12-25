import { useEffect } from 'react'
import { App } from '@capacitor/app'
import { useNavigate } from 'react-router-dom'
import { onReminderTap, planReminders } from './reminders'

// Connects the Android app to the back button and to reminders. Shows nothing.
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
    ]
    const leaving = () => document.visibilityState === 'hidden' && planReminders()
    document.addEventListener('visibilitychange', leaving)
    planReminders()
    return () => {
      listeners.forEach((l) => l.then((handle) => handle.remove()))
      document.removeEventListener('visibilitychange', leaving)
    }
  }, [navigate])

  return null
}
