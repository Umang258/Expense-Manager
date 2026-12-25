import { useCallback, useEffect, useRef, useState } from 'react'
import { format } from 'date-fns'
import ReceiptImage from './ReceiptImage'
import { readText } from '../services/ocr'
import { shrinkPhoto } from '../services/photo'
import { parseReceipt } from '../utils/receiptText'

const buttonClass = 'px-3 py-2 rounded-xl text-sm font-medium border border-app text-app hover:bg-app-muted transition-colors cursor-pointer disabled:opacity-50'

// receipt: null, { id } for a saved photo, or { blob } for a new one.
// firstPhoto: a photo that was chosen before the form opened. It is read straight away.
export default function ReceiptField({ receipt, onChange, onRead, firstPhoto }) {
  const [status, setStatus] = useState('')
  const [reading, setReading] = useState(false)
  const started = useRef(null)
  const open = useRef(false)

  useEffect(() => {
    open.current = true
    return () => { open.current = false }
  }, [])

  const read = useCallback(async (blob) => {
    setReading(true)
    setStatus('Getting the text reader ready...')
    try {
      const text = await readText(blob, (p) => setStatus(`Reading the receipt... ${Math.round(p * 100)}%`))
      if (!open.current) return // the form was closed, and may be in use for something else
      const details = parseReceipt(text, format(new Date(), 'yyyy-MM-dd'))
      const names = { amount: 'amount', date: 'date', merchant: 'merchant' }
      const found = Object.keys(names).filter((k) => details[k])
      onRead(details)
      setStatus(found.length ? `Found the ${found.join(', ')}. Please check everything before saving.` : "Couldn't read this receipt. Please fill in the details yourself.")
    } catch (err) {
      setStatus(err.message)
    } finally {
      setReading(false)
    }
  }, [onRead])

  const choose = useCallback(async (file, readNow) => {
    setStatus('')
    try {
      const blob = await shrinkPhoto(file)
      if (!open.current) return
      onChange({ blob })
      if (readNow) await read(blob)
    } catch (err) {
      setStatus(err.message)
    }
  }, [onChange, read])

  useEffect(() => {
    if (!firstPhoto || started.current === firstPhoto) return
    started.current = firstPhoto
    choose(firstPhoto, true)
  }, [firstPhoto, choose])

  const handleFile = (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (file) choose(file, false)
  }

  return (
    <div>
      <span className="block text-sm font-medium text-app mb-2">Receipt</span>
      {receipt && <ReceiptImage {...receipt} alt="Receipt" className="h-40 rounded-xl mb-2" />}
      <div className="flex flex-wrap gap-2">
        <label className={buttonClass}>
          {receipt ? 'Replace photo' : 'Add photo'}
          <input type="file" accept="image/*" onChange={handleFile} disabled={reading} className="sr-only" />
        </label>
        {receipt?.blob && <button type="button" onClick={() => read(receipt.blob)} disabled={reading} className={buttonClass}>Read details</button>}
        {receipt && <button type="button" onClick={() => { onChange(null); setStatus('') }} disabled={reading} className={buttonClass}>Remove</button>}
      </div>
      <p role="status" className={status ? 'mt-2 text-sm text-app-muted' : 'sr-only'}>{status}</p>
    </div>
  )
}
