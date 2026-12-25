import { useCallback, useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { createTransaction, updateTransaction } from '../services/outbox'
import Modal from './Modal'
import Dropdown from './Dropdown'
import ReceiptField from './ReceiptField'
import { useList } from '../hooks/useList'
import { api } from '../services/api'
import { isLocal } from '../services/mode'
import { useAccounts } from '../hooks/useAccounts'
import { useCategories } from '../hooks/useCategories'
import { format } from 'date-fns'
import { amountStep, getMainCurrency } from '../utils/currencies'
import { formatCurrency } from '../utils/helpers'
import { sumAmounts } from '../utils/money'
import { PAYMENT_METHODS } from '../utils/constants'

function toDateStr(val) {
  if (!val) return format(new Date(), 'yyyy-MM-dd')
  if (typeof val === 'string') return val.slice(0, 10)
  const d = val?.toDate ? val.toDate() : new Date(val)
  return format(d, 'yyyy-MM-dd')
}

export default function TransactionModal({ isOpen, onClose, type = 'expense', transaction, firstPhoto, onSuccess, onTypeChange }) {
  const [duplicating, setDuplicating] = useState(false)
  const isEdit = !!transaction && !duplicating
  const { accounts } = useAccounts()
  const [places, refetchPlaces] = useList('places')
  const [receipt, setReceipt] = useState(null)
  // A closed account can only stay on a transaction that already uses it
  const accountOptions = accounts.filter((a) => !a.closed || (isEdit && a.id === transaction.accountId))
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
    getValues,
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
      accountId: '',
      merchant: '',
      location: '',
      rate: '',
    },
  })

  const wasOpen = useRef(false)
  useEffect(() => {
    const switched = wasOpen.current && isOpen && !transaction
    wasOpen.current = isOpen
    if (switched) {
      // Keeps what was typed. The categories are different.
      setValue('type', type)
      setValue('categoryId', '')
      setValue('categoryName', '')
      return
    }
    if (isOpen && transaction) {
      reset({
        type: transaction.type,
        amount: transaction.accountAmount ?? transaction.amount,
        rate: transaction.rate ?? '',
        categoryId: transaction.categoryId || '',
        categoryName: transaction.categoryName || '',
        note: transaction.note || '',
        date: toDateStr(transaction.date),
        paymentMethod: transaction.paymentMethod || '',
        accountId: transaction.accountId || '',
        merchant: transaction.merchant || '',
        location: transaction.location || '',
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
        accountId: '',
        merchant: '',
        location: '',
        rate: '',
      })
    }
    if (isOpen) setReceipt(transaction?.receiptId ? { id: transaction.receiptId } : null)
  }, [isOpen, transaction, type, reset, setValue])

  const chooseCategory = useCallback((category) => {
    setValue('categoryId', category?.id ?? '')
    setValue('categoryName', category?.name ?? '')
  }, [setValue])

  // Chooses the default category in a new transaction
  const fallback = available.find((c) => c.isDefault)
  useEffect(() => {
    if (isOpen && !transaction && fallback && !getValues('categoryId')) chooseCategory(fallback)
  }, [isOpen, transaction, fallback, getValues, chooseCategory])

  const choosePlace = (place) => {
    setValue('merchant', place.name)
    setValue('location', place.location)
    const category = available.find((c) => c.id === place.categoryId)
    if (category) chooseCategory(category)
  }

  const savePlace = async () => {
    const { merchant, location, categoryId } = getValues()
    await api.places.save(null, { name: merchant, location, categoryId }).then(refetchPlaces, (err) => setError('root', { message: err.message }))
  }

  // What was typed already is kept
  const fillFromReceipt = useCallback(({ amount, date, merchant }) => {
    if (amount && !getValues('amount')) setValue('amount', amount)
    if (date) setValue('date', date)
    if (merchant && !getValues('merchant')) setValue('merchant', merchant)
  }, [getValues, setValue])

  const account = accountOptions.find((a) => a.id === watch('accountId')) ?? accountOptions.find((a) => !a.foreign) ?? accountOptions[0]
  const rate = watch('rate') || account?.rate
  const chooseAccount = (id) => {
    setValue('accountId', id)
    setValue('rate', '') // each currency has its own
  }

  const onSubmit = async (data) => {
    const amount = parseFloat(data.amount)
    if (isNaN(amount) || amount <= 0) return
    const accountId = account?.id
    const payload = {
      type: data.type,
      amount,
      categoryId: data.categoryId,
      categoryName: data.categoryName,
      note: data.note?.trim() || '',
      date: data.date,
    }
    if (data.paymentMethod) payload.paymentMethod = data.paymentMethod
    if (accountId) Object.assign(payload, { accountId, merchant: data.merchant.trim(), location: data.location.trim(), ...(account.foreign && { rate }) })
    try {
      if (isLocal()) payload.receiptId = receipt?.blob ? await api.receipts.add(receipt.blob) : (receipt?.id ?? null)
      if (isEdit) {
        await updateTransaction(transaction, payload)
      } else {
        await createTransaction(payload)
      }
    } catch (err) {
      setError('root', { message: err.message || 'Failed to save transaction' })
      return
    }
    reset()
    setDuplicating(false)
    onSuccess?.()
    onClose()
  }

  const startDuplicate = () => {
    setDuplicating(true)
    setReceipt(null) // each photo belongs to one transaction
    setValue('date', format(new Date(), 'yyyy-MM-dd'))
  }

  const handleClose = () => {
    reset()
    setDuplicating(false)
    onClose()
  }

  const inputClass = "w-full px-4 py-2.5 rounded-xl border border-app bg-app-muted/30 text-app placeholder:text-app-subtle focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.25)] focus:border-[hsl(var(--color-primary))] transition-shadow"
  const btnPrimary = "flex-1 py-2.5 rounded-xl font-medium text-white transition-opacity disabled:opacity-50"
  const btnSecondary = "flex-1 py-2.5 rounded-xl font-medium border border-app text-app-muted hover:bg-app-muted transition-colors"

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title={`${isEdit ? 'Edit' : duplicating ? 'Duplicate' : 'Add'} ${type === 'income' ? 'Income' : 'Expense'}`}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {onTypeChange && (
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-app-muted">
            {['expense', 'income'].map((t) => (
              <button key={t} type="button" aria-pressed={type === t} onClick={() => onTypeChange(t)} className={`py-2 rounded-lg text-sm font-medium transition-colors ${type === t ? 'bg-app-primary text-white' : 'text-app-muted'}`}>{t === 'expense' ? 'Expense' : 'Income'}</button>
            ))}
          </div>
        )}
        <div>
          <label className="block text-sm font-medium text-app mb-2">Amount{account?.foreign && ` (${account.currency})`} *</label>
          <input
            type="number"
            step={amountStep(account?.currency)}
            min={amountStep(account?.currency)}
            {...register('amount', { required: 'Amount is required', min: { value: Number(amountStep(account?.currency)), message: 'Amount must be positive' } })}
            className={`${inputClass} font-display font-bold text-3xl`}
            inputMode="decimal"
            placeholder="0.00"
          />
          {errors.amount && <p className="mt-1.5 text-sm" style={{ color: 'hsl(var(--color-error))' }}>{errors.amount.message}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium text-app mb-2">Category *</label>
          <Dropdown
            value={watch('categoryId')}
            onChange={(id) => chooseCategory(categories.find((c) => c.id === id))}
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
            placeholder="Select category"
            disabled={loading}
          />
          <input type="hidden" {...register('categoryId', { required: 'Category is required' })} />
          {errors.categoryId && <p className="mt-1.5 text-sm" style={{ color: 'hsl(var(--color-error))' }}>{errors.categoryId.message}</p>}
        </div>
        {accountOptions.length > 0 && (
          <>
            <div>
              <label className="block text-sm font-medium text-app mb-2">Account *</label>
              <Dropdown
                value={account.id}
                onChange={(id) => id && chooseAccount(id)}
                options={accountOptions.map((a) => ({ value: a.id, label: a.foreign ? `${a.name} (${a.currency})` : a.name }))}
              />
            </div>
            {account.foreign && (
              <div>
                <label htmlFor={`rate-${type}`} className="block text-sm font-medium text-app mb-2">Exchange rate: 1 {account.currency} in {getMainCurrency()} *</label>
                <input id={`rate-${type}`} type="number" step="any" min="0" value={rate} onChange={(e) => setValue('rate', e.target.value)} className={inputClass} />
                {watch('amount') > 0 && <p className="mt-1.5 text-sm text-app-muted">Counted as {formatCurrency(sumAmounts([watch('amount') * rate]))} in reports and budgets.</p>}
              </div>
            )}
            <div>
              <label htmlFor={`merchant-${type}`} className="block text-sm font-medium text-app mb-2">{type === 'income' ? 'Received from' : 'Merchant'}</label>
              <input id={`merchant-${type}`} type="text" {...register('merchant')} className={inputClass} placeholder="Optional" />
              {places.length > 0 && !watch('merchant') && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {places.slice(0, 6).map((p) => (
                    <button key={p.id} type="button" onClick={() => choosePlace(p)} className="px-3 py-1.5 rounded-full text-sm border border-app text-app hover:bg-app-muted">
                      {p.favorite && '★ '}{p.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label htmlFor={`location-${type}`} className="block text-sm font-medium text-app mb-2">Location</label>
              <input id={`location-${type}`} type="text" {...register('location')} className={inputClass} placeholder="Optional" />
              {watch('merchant')?.trim() && !places.some((p) => p.name.toLowerCase() === watch('merchant').trim().toLowerCase()) && (
                <button type="button" onClick={savePlace} className="mt-2 text-sm font-medium text-app-primary hover:underline">Save as a place</button>
              )}
            </div>
          </>
        )}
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
        {isLocal() && isOpen && <ReceiptField receipt={receipt} onChange={setReceipt} onRead={fillFromReceipt} firstPhoto={firstPhoto} />}
        {errors.root && <p className="text-sm" role="alert" style={{ color: 'hsl(var(--color-error))' }}>{errors.root.message}</p>}
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={handleClose} className={btnSecondary}>Cancel</button>
          {isEdit && <button type="button" onClick={startDuplicate} className={btnSecondary}>Duplicate</button>}
          <button type="submit" disabled={isSubmitting} className={btnPrimary} style={{ backgroundColor: 'hsl(var(--color-primary))' }}>
            {isSubmitting ? (isEdit ? 'Saving...' : 'Adding...') : (isEdit ? 'Save' : 'Add')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
