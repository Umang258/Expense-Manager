import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { api } from '../services/api'
import Modal from './Modal'
import Dropdown from './Dropdown'
import { useCategories } from '../hooks/useCategories'
import { format } from 'date-fns'

const PAYMENT_METHODS = [
  'Cash',
  'UPI',
  'Paytm',
  'Google Pay',
  'PhonePe',
  'BHIM',
  'Amazon Pay',
  'Credit Card',
  'Debit Card',
  'Net Banking',
  'Bank Transfer',
  'Cheque',
  'Other',
]

function toDateStr(val) {
  if (!val) return format(new Date(), 'yyyy-MM-dd')
  if (typeof val === 'string') return val.slice(0, 10)
  const d = val?.toDate ? val.toDate() : new Date(val)
  return format(d, 'yyyy-MM-dd')
}

export default function TransactionModal({ isOpen, onClose, type = 'expense', transaction, onSuccess }) {
  const isEdit = !!transaction
  const { categories: available, loading } = useCategories(type)
  // Keep showing the transaction's category if it has since been deleted
  const categories =
    transaction?.categoryId && !loading && !available.some((c) => c.id === transaction.categoryId)
      ? [...available, { id: transaction.categoryId, name: transaction.categoryName }]
      : available
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: {
      type,
      amount: '',
      categoryId: '',
      categoryName: '',
      note: '',
      date: format(new Date(), 'yyyy-MM-dd'),
      paymentMethod: '',
    },
  })

  useEffect(() => {
    if (isOpen && transaction) {
      reset({
        type: transaction.type,
        amount: transaction.amount,
        categoryId: transaction.categoryId || '',
        categoryName: transaction.categoryName || '',
        note: transaction.note || '',
        date: toDateStr(transaction.date),
        paymentMethod: transaction.paymentMethod || '',
      })
    } else if (isOpen && !transaction) {
      reset({
        type,
        amount: '',
        categoryId: '',
        categoryName: '',
        note: '',
        date: format(new Date(), 'yyyy-MM-dd'),
        paymentMethod: '',
      })
    }
  }, [isOpen, transaction, type, reset])

  const onSubmit = async (data) => {
    const amount = parseFloat(data.amount)
    if (isNaN(amount) || amount <= 0) return
    const payload = {
      type: data.type,
      amount,
      categoryId: data.categoryId,
      categoryName: data.categoryName,
      note: data.note?.trim() || '',
      date: data.date,
    }
    if (data.paymentMethod) payload.paymentMethod = data.paymentMethod
    try {
      if (isEdit) {
        await api.transactions.update(transaction.id, payload)
      } else {
        await api.transactions.create(payload)
      }
    } catch (err) {
      setError('root', { message: err.message || 'Failed to save transaction' })
      return
    }
    reset()
    onSuccess?.()
    onClose()
  }

  const handleClose = () => {
    reset()
    onClose()
  }

  const inputClass = "w-full px-4 py-2.5 rounded-xl border border-app bg-app-muted/30 text-app placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.25)] focus:border-[hsl(var(--color-primary))] transition-shadow"
  const btnPrimary = "flex-1 py-2.5 rounded-xl font-medium text-white transition-opacity disabled:opacity-50"
  const btnSecondary = "flex-1 py-2.5 rounded-xl font-medium border border-app text-app-muted hover:bg-app-muted transition-colors"

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title={`${isEdit ? 'Edit' : 'Add'} ${type === 'income' ? 'Income' : 'Expense'}`}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-app mb-2">Amount *</label>
          <input
            type="number"
            step="0.01"
            min="0.01"
            {...register('amount', { required: 'Amount is required', min: { value: 0.01, message: 'Amount must be positive' } })}
            className={inputClass}
            placeholder="0.00"
          />
          {errors.amount && <p className="mt-1.5 text-sm" style={{ color: 'hsl(var(--color-error))' }}>{errors.amount.message}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium text-app mb-2">Category *</label>
          <Dropdown
            value={watch('categoryId')}
            onChange={(id) => {
              const cat = categories.find((c) => c.id === id)
              setValue('categoryId', id)
              setValue('categoryName', cat?.name || '')
            }}
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
            placeholder="Select category"
            disabled={loading}
          />
          <input type="hidden" {...register('categoryId', { required: 'Category is required' })} />
          {errors.categoryId && <p className="mt-1.5 text-sm" style={{ color: 'hsl(var(--color-error))' }}>{errors.categoryId.message}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium text-app mb-2">Date *</label>
          <input type="date" {...register('date', { required: true })} className={inputClass} />
        </div>
        <div>
          <label className="block text-sm font-medium text-app mb-2">Note</label>
          <input type="text" {...register('note')} className={inputClass} placeholder="Optional note" />
        </div>
        {type === 'expense' && (
          <div>
            <label className="block text-sm font-medium text-app mb-2">Payment Method</label>
            <Dropdown
              value={watch('paymentMethod')}
              onChange={(val) => setValue('paymentMethod', val)}
              options={PAYMENT_METHODS.map((m) => ({ value: m, label: m }))}
              placeholder="Select payment method"
            />
          </div>
        )}
        {errors.root && <p className="text-sm" role="alert" style={{ color: 'hsl(var(--color-error))' }}>{errors.root.message}</p>}
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={handleClose} className={btnSecondary}>Cancel</button>
          <button type="submit" disabled={isSubmitting} className={btnPrimary} style={{ backgroundColor: 'hsl(var(--color-primary))' }}>
            {isSubmitting ? (isEdit ? 'Saving...' : 'Adding...') : (isEdit ? 'Save' : 'Add')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
