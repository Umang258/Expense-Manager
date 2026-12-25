import { useEffect, useState } from 'react'
import Layout from '../components/Layout'
import Modal from '../components/Modal'
import ReceiptImage from '../components/ReceiptImage'
import TransactionModal from '../components/TransactionModal'
import { useAuth } from '../context/AuthContext'
import { useTransactions } from '../hooks/useTransactions'
import { api } from '../services/api'
import { formatCurrency, formatDate } from '../utils/helpers'

const PAGE_SIZE = 24

export default function Receipts() {
  const { user } = useAuth()
  const { transactions, loading, refetch } = useTransactions(user?.id)
  const [photo, setPhoto] = useState(null)
  const [viewing, setViewing] = useState(null)
  const [editing, setEditing] = useState(null)
  const [visible, setVisible] = useState(PAGE_SIZE)
  const withReceipt = transactions.filter((t) => t.receiptId)

  useEffect(() => {
    api.receipts.sweep().catch((err) => console.error('Could not clean up receipts:', err.message))
  }, [])

  const remove = async () => {
    if (!window.confirm('Delete this photo? The transaction is kept.')) return
    try {
      await api.transactions.update(viewing.id, { ...viewing, receiptId: null })
      setViewing(null)
      refetch()
    } catch (err) {
      alert(err.message)
    }
  }

  const buttonClass = 'flex-1 py-2.5 rounded-xl text-sm font-medium border border-app text-app hover:bg-app-muted'
  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold text-app">Receipts</h1>
          <label className="px-4 py-2.5 rounded-xl text-sm font-medium text-white bg-app-primary cursor-pointer focus-within:outline-2 outline-offset-2 outline-[hsl(var(--color-primary))]">
            Scan receipt
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => { setPhoto(e.target.files[0] ?? null); e.target.value = '' }} />
          </label>
        </div>
        <p className="text-sm text-app-muted">Photos are read and stored on this device. The text reader downloads about 7 MB the first time.</p>

        {!loading && withReceipt.length === 0 && (
          <p className="rounded-2xl p-12 text-center border border-app-light bg-app-elevated text-app-muted">No receipts yet. Scan one, and the amount, date and shop are filled in for you to check.</p>
        )}
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {withReceipt.slice(0, visible).map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => setViewing(t)} className="w-full text-left rounded-2xl overflow-hidden border border-app-light bg-app-elevated shadow-app">
                <ReceiptImage id={t.receiptId} alt={`Receipt from ${t.merchant || t.categoryName}`} className="h-36" />
                <span className="block p-3">
                  <span className="block font-medium text-app truncate">{t.merchant || t.categoryName}</span>
                  <span className="block text-sm text-app-muted">{formatDate(t.date)}</span>
                  <span className="block font-semibold text-app">{formatCurrency(t.amount)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {withReceipt.length > visible && <button type="button" onClick={() => setVisible((n) => n + PAGE_SIZE)} className="w-full py-2.5 rounded-xl text-sm font-medium text-app-muted hover:bg-app-muted">Show more ({withReceipt.length - visible} left)</button>}
      </div>

      <Modal isOpen={Boolean(viewing)} onClose={() => setViewing(null)} title={viewing?.merchant || viewing?.categoryName || ''}>
        {viewing && (
          <div className="space-y-4">
            <ReceiptImage id={viewing.receiptId} alt="Receipt" className="rounded-xl min-h-40" />
            <p className="text-sm text-app-muted">{formatDate(viewing.date)} · {formatCurrency(viewing.amount)}</p>
            <div className="flex gap-3">
              <button type="button" onClick={remove} className={buttonClass}>Delete photo</button>
              <button type="button" onClick={() => { setEditing(viewing); setViewing(null) }} className={buttonClass}>Edit transaction</button>
            </div>
          </div>
        )}
      </Modal>
      <TransactionModal isOpen={Boolean(photo)} firstPhoto={photo} onClose={() => setPhoto(null)} type="expense" onSuccess={refetch} />
      <TransactionModal isOpen={Boolean(editing)} transaction={editing} onClose={() => setEditing(null)} type={editing?.type} onSuccess={refetch} />
    </Layout>
  )
}
