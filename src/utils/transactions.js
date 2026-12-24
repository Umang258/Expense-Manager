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

export function filterTransactions(transactions, { type = 'all', categoryId = '', search = '', from = '', to = '' } = {}) {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  return transactions.filter((t) => {
    if (type !== 'all' && t.type !== type) return false
    if (categoryId && t.categoryId !== categoryId) return false
    const day = dateKey(t)
    if ((from && day < from) || (to && day > to)) return false
    const text = [t.categoryName, t.note, t.paymentMethod, t.amount].join(' ').toLowerCase()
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
  const rows = transactions.map((t) => [
    dateKey(t),
    t.type === 'income' ? 'Income' : 'Expense',
    t.categoryName,
    Number(t.amount),
    t.paymentMethod,
    t.note,
  ])
  return [['Date', 'Type', 'Category', 'Amount', 'Payment Method', 'Note'], ...rows]
    .map((row) => row.map(csvCell).join(','))
    .join('\r\n')
}

export function downloadCsv(transactions, name) {
  // The leading mark tells Excel that the file is UTF-8
  const url = URL.createObjectURL(new Blob(['\uFEFF', toCsv(transactions)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${name}.csv`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
