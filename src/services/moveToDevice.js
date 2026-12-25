import { format } from 'date-fns'
import { fromOnlineAccount, readAll, replaceAll } from '../local/backup'
import { api } from './api'
import { isOffline } from './connection'

export const hasLocalRecords = async () => (await readAll()).transactions.length > 0

// Copies the signed-in online account to this device. Nothing online is changed.
export async function copyToDevice() {
  const now = new Date()
  const [categories, transactions, budgets, recurring] = await Promise.all([
    api.categories.list(),
    api.transactions.list(),
    api.budgets.list(now.getFullYear(), now.getMonth() + 1),
    api.recurring.list(),
  ])
  // Without internet these would be older copies, which may be incomplete
  if (isOffline()) throw new Error('You need internet to copy your online records. Nothing was changed.')
  await replaceAll(fromOnlineAccount({ categories, transactions, budgets, recurring, month: format(now, 'yyyy-MM') }))
  return transactions.length
}
