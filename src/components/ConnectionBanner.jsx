import { isLocal } from '../services/mode'
import { useOffline } from '../services/connection'
import { useOutbox } from '../services/outbox'

export default function ConnectionBanner() {
  const offline = useOffline()
  const waiting = useOutbox()
  const refused = waiting.filter((e) => e.error).length
  const unsent = waiting.length - refused
  // Records kept on this device don't need a connection
  if (isLocal() || (!offline && waiting.length === 0)) return null

  const messages = []
  if (offline) messages.push("You're offline. Showing the latest data saved on this device.")
  if (unsent) messages.push(`${unsent} ${unsent === 1 ? 'transaction' : 'transactions'} waiting to be sent.`)
  if (refused) messages.push(`${refused} couldn't be saved. Edit or delete ${refused === 1 ? 'it' : 'them'} in your transactions.`)
  return (
    <div role="status" className="print:hidden border-b border-app-light" style={{ backgroundColor: 'hsl(var(--color-warning-bg))' }}>
      <p className="max-w-6xl mx-auto px-4 sm:px-6 py-2 text-sm text-app">{messages.join(' ')}</p>
    </div>
  )
}
