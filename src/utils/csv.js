// Reads bank statements and other CSV files

export function parseCsv(input) {
  const text = input.replace(/^\uFEFF/, '')
  const start = text.slice(0, 5000)
  const count = (c) => start.split(c).length
  const separator = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0]
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') cell += text[++i]
      else quoted = false
    } else if (c === '"' && cell.trim() === '') {
      cell = ''
      quoted = true
    } else if (c === separator || c === '\n') {
      row.push(cell.trim())
      cell = ''
      if (c === '\n') {
        rows.push(row)
        row = []
      }
    } else cell += c
  }
  row.push(cell.trim())
  rows.push(row)
  return rows.filter((r) => r.some(Boolean))
}

export const COLUMNS = {
  date: { label: 'Date', match: /\bdate\b|^txn dt/i },
  debit: { label: 'Money out', match: /debit|withdraw|paid out|money out|^dr$/i },
  credit: { label: 'Money in', match: /credit|deposit|paid in|money in|^cr$/i },
  amount: { label: 'Amount', match: /^(?!account).*(amount|amt|value)\b/i },
  type: { label: 'Income or expense', match: /^type$|dr\s*\/\s*cr|cr\s*\/\s*dr|transaction type/i },
  category: { label: 'Category', match: /categor/i },
  merchant: { label: 'Merchant', match: /merchant|payee|shop|received from/i },
  note: { label: 'Note', match: /note|narration|description|particular|remark|details|memo/i },
  paymentMethod: { label: 'Payment method', match: /payment (method|mode)|^mode$/i },
}

// Returns the column number for each field that could be recognised
export function guessMapping(headers) {
  const mapping = {}
  const used = new Set()
  // "Dr / Cr" says which way the money went, so it is looked for before "debit" and "credit"
  for (const field of ['date', 'type', 'debit', 'credit', 'category', 'merchant', 'note', 'paymentMethod', 'amount']) {
    const index = headers.findIndex((h, i) => !used.has(i) && COLUMNS[field].match.test(h))
    if (index < 0) continue
    mapping[field] = index
    used.add(index)
  }
  return mapping
}

const hasAmount = (m) => [m.amount, m.debit, m.credit].some((i) => i !== undefined)

// Bank files often have the account's details above the table
export function findHeader(rows) {
  const index = rows.slice(0, 40).findIndex((r) => {
    const m = guessMapping(r)
    return m.date !== undefined && hasAmount(m)
  })
  return Math.max(0, index)
}

// Returns a number, or null. Handles 1,234.50 and 1.234,50 and (500) and 500 Dr
export function parseAmount(value) {
  const text = String(value ?? '').trim()
  const digits = text.replace(/[^\d.,]/g, '').replace(/^[.,]+(?=\d+[.,])|[.,]+$/g, '')
  if (!/\d/.test(digits)) return null
  const comma = digits.lastIndexOf(',')
  const decimalComma = comma > digits.lastIndexOf('.') && (digits.includes('.') || digits.length - comma - 1 !== 3) && digits.indexOf(',') === comma
  const number = Number(decimalComma ? digits.replace(/\./g, '').replace(',', '.') : digits.replace(/,/g, ''))
  if (!Number.isFinite(number)) return null
  return /^\(.*\)$|^[^\d]*[-−]|[-−]$|\bdr\.?$/i.test(text) ? -number : number
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
export const DATE_FORMATS = { dmy: 'Day, month, year', mdy: 'Month, day, year', ymd: 'Year, month, day' }

export function parseDate(value, order) {
  const parts = String(value ?? '').trim().match(/^(\d{1,4}|[a-z]+)[\s/.,-]+(\d{1,2}|[a-z]+)[\s/.,-]+(\d{1,4})(?!\d)/i)?.slice(1)
  if (!parts) return null
  const [y, m, d] = ['y', 'm', 'd'].map((p) => parts[order.indexOf(p)])
  const month = /^\d+$/.test(m) ? Number(m) : MONTHS.indexOf(m.slice(0, 3).toLowerCase()) + 1
  if (!/^(\d{2}|\d{4})$/.test(y) || !/^\d{1,2}$/.test(d)) return null
  const date = new Date(Date.UTC(y.length === 2 ? 2000 + Number(y) : Number(y), month - 1, Number(d)))
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== Number(d)) return null
  return date.toISOString().slice(0, 10)
}

// 03/04/2026 can be read two ways, so the user can change this
export function guessDateFormat(values) {
  const count = (order) => values.filter((v) => parseDate(v, order)).length
  return ['dmy', 'mdy', 'ymd'].sort((a, b) => count(b) - count(a))[0]
}

// positive: what an amount without a minus sign is, if no column says so
export function readRows(rows, mapping, { dateFormat, positive }) {
  const cell = (row, field) => (mapping[field] === undefined ? '' : (row[mapping[field]] ?? '').replace(/^'(?=[=+\-@])/, ''))
  return rows.map((row, index) => {
    const date = parseDate(cell(row, 'date'), dateFormat)
    const [out, into, amount] = ['debit', 'credit', 'amount'].map((f) => parseAmount(cell(row, f)))
    let type
    let value
    if (out || into) {
      type = out ? 'expense' : 'income'
      value = out || into
    } else {
      value = amount
      const word = cell(row, 'type')
      if (/^(income|credit|cr|deposit|in)\b/i.test(word)) type = 'income'
      else if (/^(expense|debit|dr|withdraw|out)/i.test(word)) type = 'expense'
      else type = amount < 0 ? (positive === 'income' ? 'expense' : 'income') : positive
    }
    const error = !date ? 'Date not recognised' : out && into ? 'Money in and out on one row' : !value ? 'No amount' : ''
    return {
      index, error, date, type, amount: Math.abs(value ?? 0),
      categoryName: cell(row, 'category'), note: cell(row, 'note'), merchant: cell(row, 'merchant'), paymentMethod: cell(row, 'paymentMethod'),
    }
  })
}

// Marks rows with the same day, type and amount as an entry already in the account. Two
// equal rows are both marked only if there are two such entries.
export function markDuplicates(rows, transactions, accountId) {
  const key = (t, amount) => `${String(t.date).slice(0, 10)}|${t.type}|${Number(amount)}`
  const left = new Map()
  for (const t of transactions) {
    if (t.accountId !== accountId) continue
    const k = key(t, t.accountAmount ?? t.amount)
    left.set(k, (left.get(k) ?? 0) + 1)
  }
  return rows.map((row) => {
    const k = key(row, row.amount)
    const duplicate = !row.error && left.get(k) > 0
    if (duplicate) left.set(k, left.get(k) - 1)
    return { ...row, duplicate }
  })
}
