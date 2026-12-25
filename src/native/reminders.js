import { LocalNotifications } from '@capacitor/local-notifications'
import { addDays, format, getISOWeek, set } from 'date-fns'
import { localApi } from '../local/api'
import { getLockState } from '../local/lock'
import { getBackupSchedule, readJson, writeJson } from '../utils/preferences'
import { amountsHidden } from '../utils/privacy'
import { buildReminders } from '../utils/reminders'

// Android shows notifications while the app is closed only if they were planned earlier.
// So each time the app is left, the reminders for the coming days are worked out in advance.
const DAYS = 14
const HOUR = 9 // Android may show them up to an hour later, to save battery
const FIRST_ID = 1000
const PLANNED = 'plannedReminders' // [{ at, keys }]
const DONE = 'notified'

const planIds = Array.from({ length: DAYS }, (_, i) => ({ id: FIRST_ID + i }))
// "Make a backup" has a new id each day. Once a week is enough for a notification.
const keyOf = (item, day) => (item.type === 'backup' ? `backup:week${getISOWeek(day)}` : item.id)

export async function allowReminders() {
  return (await LocalNotifications.requestPermissions()).display === 'granted'
}

let planning = Promise.resolve()
// One at a time, or two plans could mix
export function planReminders() {
  planning = planning.then(plan).catch((err) => console.error('Could not plan reminders:', err.message))
  return planning
}

async function plan() {
  if (getLockState().locked) return // the records can't be read, so the last plan stays
  const { off = [], notifications, details } = readJson('reminders', {})
  const now = new Date()
  // What was planned for earlier has been shown
  const done = new Set([...readJson(DONE, []), ...readJson(PLANNED, []).filter((p) => p.at <= now.getTime()).flatMap((p) => p.keys)])
  await LocalNotifications.cancel({ notifications: planIds })
  writeJson(PLANNED, [])
  writeJson(DONE, [...done].slice(-200))
  if (!notifications || (await LocalNotifications.checkPermissions()).display !== 'granted') return

  const [transactions, alerts, recurring, accounts, people, goals, invoices] = await Promise.all([
    localApi.transactions.list(),
    localApi.budgets.alerts(now.getFullYear(), now.getMonth() + 1),
    localApi.recurring.list(),
    localApi.accounts.list(),
    localApi.people.list(),
    localApi.goals.list(),
    localApi.invoices.list(),
  ])
  const backup = { schedule: getBackupSchedule(), last: localStorage.getItem('lastBackup') }
  const skip = new Set([...done, ...readJson('remindersSeen', [])])
  const showDetails = details && !amountsHidden()
  const list = []
  const planned = []
  for (let i = 0; i < DAYS; i++) {
    const at = set(addDays(now, i), { hours: HOUR, minutes: 0, seconds: 0, milliseconds: 0 })
    if (at <= now) continue
    // Budgets start again in a new month, so this month's warnings say nothing about it
    const sameMonth = format(at, 'yyyy-MM') === format(now, 'yyyy-MM')
    const items = buildReminders({ transactions, alerts: sameMonth ? alerts : [], recurring, accounts, people, goals, invoices, backup, off, now: at }).filter((item) => !skip.has(keyOf(item, at)))
    if (items.length === 0) continue
    const keys = items.map((item) => keyOf(item, at))
    keys.forEach((k) => skip.add(k))
    planned.push({ at: at.getTime(), keys })
    list.push({
      id: FIRST_ID + i,
      title: 'Expense Manager',
      body: [...new Set(items.map((item) => (showDetails ? item.text : item.plain)))].join('\n'),
      schedule: { at, allowWhileIdle: true },
      isExactNotification: false,
      extra: { to: items.length === 1 ? items[0].to : '/' },
    })
  }
  if (list.length === 0) return
  await LocalNotifications.schedule({ notifications: list })
  writeJson(PLANNED, planned)
}

export const onReminderTap = (open) => LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => open(notification.extra?.to ?? '/'))
