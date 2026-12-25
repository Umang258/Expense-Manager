import { invoiceTotals } from '../utils/invoices.js'
import { fromMinor, toMinor } from '../utils/money.js'
import { newId, transact } from './db.js'
import { fail, find, pickCategory, pickMainAccount, readAmount, readDay, text } from './shared.js'

const readNumber = (value, min, max, message) => {
  const number = Number(value || 0)
  return number >= min && number <= max ? number : fail(message)
}

const lineJson = ({ priceMinor, ...line }) => ({ ...line, price: fromMinor(priceMinor) })
const invoiceJson = (invoice) => ({ ...invoice, lines: invoice.lines.map(lineJson) })

export const invoices = {
  list: () =>
    transact(['invoices'], 'readonly', async (db) =>
      (await db.getAll('invoices')).map(invoiceJson).sort((a, b) => b.issueDay.localeCompare(a.issueDay) || (a.id < b.id ? 1 : -1))
    ),

  save: (id, data) =>
    transact(['invoices'], 'readwrite', async (db) => {
      const current = id ? await find(db, 'invoices', id, 'Invoice') : { id: newId(), paidDay: '', transactionId: null }
      if (current.paidDay) fail('This invoice is paid. Mark it as unpaid to change it.')
      const number = text(data.number) || fail('Invoice number is required')
      if ((await db.getAll('invoices')).some((i) => i.id !== id && i.number.toLowerCase() === number.toLowerCase())) fail(`Invoice ${number} already exists`)
      const issueDay = readDay(data.issueDay)
      const dueDay = data.dueDay ? readDay(data.dueDay) : ''
      if (dueDay && dueDay < issueDay) fail('The due date must be after the invoice date')
      const lines = data.lines.map((l) => ({
        description: text(l.description) || fail('Describe every item'),
        quantity: readNumber(l.quantity, 0.001, 1e6, 'Quantities must be above zero'),
        priceMinor: toMinor(l.price) >= 0 && l.price !== '' ? toMinor(l.price) : fail('Every item needs a price'),
        taxPercent: readNumber(l.taxPercent, 0, 100, 'Tax must be between 0 and 100%'),
      }))
      if (lines.length === 0) fail('Add at least one item')
      const invoice = {
        ...current, number, issueDay, dueDay, lines,
        customer: text(data.customer) || fail('Customer is required'),
        customerDetails: text(data.customerDetails),
        discountPercent: readNumber(data.discountPercent, 0, 100, 'The discount must be between 0 and 100%'),
        notes: text(data.notes),
      }
      if (toMinor(invoiceTotals(invoiceJson(invoice)).total) === null) fail('The total is too large')
      await db.put('invoices', invoice)
    }),

  // The payment and the income are saved together. Leave out accountId if the income is
  // already recorded.
  markPaid: (id, { date, accountId, categoryId }) =>
    transact(['invoices', 'transactions', 'accounts', 'categories'], 'readwrite', async (db) => {
      const invoice = await find(db, 'invoices', id, 'Invoice')
      if (invoice.paidDay) fail('This invoice is already paid')
      const paidDay = readDay(date)
      let transactionId = null
      if (accountId) {
        transactionId = newId()
        await db.put('transactions', {
          id: transactionId, type: 'income', day: paidDay, amountMinor: readAmount(invoiceTotals(invoiceJson(invoice)).total),
          accountId: (await pickMainAccount(db, accountId)).id, ...(await pickCategory(db, categoryId, 'income')),
          note: `Invoice ${invoice.number}`, merchant: invoice.customer, location: '', receiptId: null, paymentMethod: '',
        })
      }
      await db.put('invoices', { ...invoice, paidDay, transactionId })
    }),

  // Also removes the income that was added with the payment
  markUnpaid: (id) =>
    transact(['invoices', 'transactions'], 'readwrite', async (db) => {
      const invoice = await find(db, 'invoices', id, 'Invoice')
      if (invoice.transactionId) await db.remove('transactions', invoice.transactionId)
      await db.put('invoices', { ...invoice, paidDay: '', transactionId: null })
    }),

  delete: (id) => transact(['invoices'], 'readwrite', (db) => db.remove('invoices', id)),
}
