import { endOfMonth, format, startOfMonth, subDays, subMonths } from 'date-fns'

const toKey = (date) => format(date, 'yyyy-MM-dd')

// The calendar day a transaction was entered for, whatever the time zone
export const dateKey = (t) => String(t.date).slice(0, 10)

// Returns the first and last day as yyyy-MM-dd. An empty value means no limit.
export function getDateRange(preset, custom = {}, now = new Date()) {
  switch (preset) {
    case 'week':
      return { from: toKey(subDays(now, 6)), to: toKey(now) }
    case 'month':
      return { from: toKey(startOfMonth(now)), to: toKey(endOfMonth(now)) }
    case 'quarter':
      return { from: toKey(startOfMonth(subMonths(now, 2))), to: toKey(endOfMonth(now)) }
    case 'custom':
      return { from: custom.from || '', to: custom.to || '' }
    default:
      return { from: '', to: '' }
  }
}

export function filterTransactions(transactions, { type = 'all', categoryId = '', accountId = '', search = '', from = '', to = '', min = '', max = '' } = {}) {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  return transactions.filter((t) => {
    if (type !== 'all' && t.type !== type) return false
    if (categoryId && t.categoryId !== categoryId) return false
    if (accountId && t.accountId !== accountId) return false
    if ((min !== '' && t.amount < Number(min)) || (max !== '' && t.amount > Number(max))) return false
    const day = dateKey(t)
    if ((from && day < from) || (to && day > to)) return false
    const text = [t.categoryName, t.merchant, t.location, t.accountName, t.note, t.paymentMethod, t.amount].join(' ').toLowerCase()
    return words.every((word) => text.includes(word))
  })
}

function csvCell(value) {
  if (typeof value === 'number') return String(value)
  let text = String(value ?? '')
  // Stops spreadsheets from running text such as "=1+1" as a formula
  if (/^\s*[=+\-@]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function toCsv(transactions) {
  // Only records kept on the device have accounts and merchants
  const local = transactions.some((t) => t.accountName)
  const foreign = transactions.some((t) => t.currency)
  const rows = transactions.map((t) => [
    dateKey(t),
    t.type === 'income' ? 'Income' : 'Expense',
    t.categoryName,
    Number(t.amount),
    t.paymentMethod,
    t.note,
    ...(local ? [t.accountName, t.merchant, t.location] : []),
    ...(foreign ? [t.accountAmount ?? '', t.currency ?? '', t.rate ?? ''] : []),
  ])
  return [['Date', 'Type', 'Category', 'Amount', 'Payment Method', 'Note', ...(local ? ['Account', 'Merchant', 'Location'] : []), ...(foreign ? ['Account Amount', 'Account Currency', 'Rate'] : [])], ...rows]
    .map((row) => row.map(csvCell).join(','))
    .join('\r\n')
}

export function downloadCsv(transactions, name) {
  // The leading mark tells Excel that the file is UTF-8
  downloadFile(`\uFEFF${toCsv(transactions)}`, `${name}.csv`, 'text/csv;charset=utf-8')
}

export function downloadFile(contents, name, type) {
  const url = URL.createObjectURL(new Blob([contents], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
