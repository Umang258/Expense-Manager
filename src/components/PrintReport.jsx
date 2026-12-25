import PrintSheet, { td, th } from './PrintSheet'
import { formatCurrency } from '../utils/helpers'
import { dateKey } from '../utils/transactions'

export default function PrintReport({ title, owner, report, groups, groupLabel, transactions, fileName, onDone }) {
  const rows = Object.entries(groups)
  const withAccounts = transactions.some((t) => t.accountName)
  return (
    <PrintSheet fileName={fileName} onDone={onDone}>
      <h1 className="text-xl font-bold">Expense report: {title}</h1>
      <p className="mb-6">{owner}</p>

      <table className="mb-6">
        <tbody>
          <tr><td className="pr-8 py-1">Total income</td><td className="text-right">{formatCurrency(report.totalIncome)}</td></tr>
          <tr><td className="pr-8 py-1">Total expenses</td><td className="text-right">{formatCurrency(report.totalExpense)}</td></tr>
          <tr className="font-bold"><td className="pr-8 py-1">Net savings</td><td className="text-right">{formatCurrency(report.netSavings)}</td></tr>
        </tbody>
      </table>

      {rows.length > 0 && (
        <>
          <h2 className="text-base font-bold mb-1">Expenses by {groupLabel.toLowerCase()}</h2>
          <table className="w-full mb-6">
            <thead><tr><th className={th}>{groupLabel}</th><th className={`${th} text-right`}>Amount</th><th className={`${th} text-right`}>Share</th></tr></thead>
            <tbody>
              {rows.map(([name, amount]) => (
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
      <table className="w-full">
        <thead><tr><th className={th}>Date</th><th className={th}>Category</th><th className={th}>{withAccounts ? 'Account' : 'Payment'}</th><th className={th}>Note</th><th className={`${th} text-right`}>Amount</th></tr></thead>
        <tbody>
          {transactions.map((t) => (
            <tr key={t.id} className="break-inside-avoid">
              <td className={`${td} whitespace-nowrap`}>{dateKey(t)}</td>
              <td className={td}>{t.categoryName}</td>
              <td className={td}>{withAccounts ? t.accountName : t.paymentMethod}</td>
              <td className={`${td} break-words`}>{[t.merchant, t.note].filter(Boolean).join(' · ')}</td>
              <td className={`${td} text-right whitespace-nowrap`}>{t.type === 'income' ? '+' : '-'}{formatCurrency(t.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </PrintSheet>
  )
}
