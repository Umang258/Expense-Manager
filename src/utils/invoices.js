import { fromMinor, toMinor } from './money.js'

// The discount is taken off before tax. Each line is rounded once, so the lines on the
// invoice always add up to its totals.
export function invoiceTotals({ lines, discountPercent = 0 }) {
  const taxes = new Map()
  let subtotal = 0
  let discount = 0
  const rows = lines.map((line) => {
    const gross = Math.round((Math.round(Number(line.quantity) * 1000) * (toMinor(line.price) ?? 0)) / 1000)
    const off = Math.round((gross * Number(discountPercent || 0)) / 100)
    const percent = Number(line.taxPercent || 0)
    subtotal += gross
    discount += off
    if (percent > 0) taxes.set(percent, (taxes.get(percent) ?? 0) + Math.round(((gross - off) * percent) / 100))
    return { ...line, total: fromMinor(gross) }
  })
  const tax = [...taxes.values()].reduce((a, b) => a + b, 0)
  return {
    rows,
    subtotal: fromMinor(subtotal),
    discount: fromMinor(discount),
    taxes: [...taxes].sort((a, b) => a[0] - b[0]).map(([percent, minor]) => ({ percent, amount: fromMinor(minor) })),
    total: fromMinor(subtotal - discount + tax),
  }
}

export const invoiceStatus = (invoice, today) => (invoice.paidDay ? 'paid' : invoice.dueDay && invoice.dueDay < today ? 'overdue' : 'unpaid')

// INV-009 is followed by INV-010
export function nextInvoiceNumber(invoices) {
  const latest = invoices.map((i) => /^(.*?)(\d+)$/.exec(i.number)).filter(Boolean).sort((a, b) => Number(b[2]) - Number(a[2]))[0]
  return latest ? latest[1] + String(Number(latest[2]) + 1).padStart(latest[2].length, '0') : 'INV-001'
}
