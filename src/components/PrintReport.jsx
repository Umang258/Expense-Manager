import { format } from 'date-fns'
import { formatCurrency } from '../utils/helpers'
import { dateKey } from '../utils/transactions'

const th = 'py-1.5 pr-3 text-left font-semibold border-b border-black'
const td = 'py-1.5 pr-3 align-top border-b border-gray-300'

// Shown only on paper or in a saved PDF
export default function PrintReport({ date, email, report, transactions }) {
  const categories = Object.entries(report.categoryTotals).sort((a, b) => b[1] - a[1])
  return (
    <div className="hidden print:block text-black text-sm" data-testid="print-report">
      <h1 className="text-xl font-bold">Expense report: {format(date, 'MMMM yyyy')}</h1>
      <p className="mb-6">{email}</p>

      <table className="mb-6">
        <tbody>
          <tr><td className="pr-8 py-1">Total income</td><td className="text-right">{formatCurrency(report.totalIncome)}</td></tr>
          <tr><td className="pr-8 py-1">Total expenses</td><td className="text-right">{formatCurrency(report.totalExpense)}</td></tr>
          <tr className="font-bold"><td className="pr-8 py-1">Net savings</td><td className="text-right">{formatCurrency(report.netSavings)}</td></tr>
        </tbody>
      </table>

      {categories.length > 0 && (
        <>
          <h2 className="text-base font-bold mb-1">Expenses by category</h2>
          <table className="w-full mb-6">
            <thead><tr><th className={th}>Category</th><th className={`${th} text-right`}>Amount</th><th className={`${th} text-right`}>Share</th></tr></thead>
            <tbody>
              {categories.map(([name, amount]) => (
                <tr key={name} className="break-inside-avoid">
                  <td className={td}>{name}</td>
                  <td className={`${td} text-right`}>{formatCurrency(amount)}</td>
                  <td className={`${td} text-right`}>{((amount / report.totalExpense) * 100).toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h2 className="text-base font-bold mb-1">Transactions</h2>
      {transactions.length === 0 ? (
        <p>No transactions this month.</p>
      ) : (
        <table className="w-full">
          <thead><tr><th className={th}>Date</th><th className={th}>Category</th><th className={th}>Payment</th><th className={th}>Note</th><th className={`${th} text-right`}>Amount</th></tr></thead>
          <tbody>
            {transactions.map((t) => (
              <tr key={t.id} className="break-inside-avoid">
                <td className={`${td} whitespace-nowrap`}>{dateKey(t)}</td>
                <td className={td}>{t.categoryName}</td>
                <td className={td}>{t.paymentMethod}</td>
                <td className={`${td} break-words`}>{t.note}</td>
                <td className={`${td} text-right whitespace-nowrap`}>{t.type === 'income' ? '+' : '-'}{formatCurrency(t.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
