import { useEffect, useRef, useState } from 'react'
import { api } from '../services/api'
import { amountsHidden } from '../utils/privacy'

// Shows a saved receipt photo. It is only loaded once it is about to be seen.
export default function ReceiptImage({ id, blob, alt, className = '' }) {
  const ref = useRef(null)
  const [url, setUrl] = useState(null)
  const [missing, setMissing] = useState(false)
  const hidden = amountsHidden()

  useEffect(() => {
    if (hidden) return
    let made = null
    let stopped = false
    const show = (image) => {
      if (stopped) return
      if (!image) return setMissing(true)
      made = URL.createObjectURL(image)
      setUrl(made)
    }
    const load = () => (blob ? show(blob) : api.receipts.get(id).then(show, () => show(null)))
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      observer.disconnect()
      load()
    }, { rootMargin: '200px' })
    observer.observe(ref.current)
    return () => {
      stopped = true
      observer.disconnect()
      if (made) URL.revokeObjectURL(made)
      setUrl(null)
    }
  }, [id, blob, hidden])

  return (
    <span ref={ref} className={`block overflow-hidden bg-app-muted ${className}`}>
      {hidden || missing ? (
        <span className="flex h-full min-h-20 items-center justify-center text-sm text-app-muted">{hidden ? 'Hidden' : 'Photo not found'}</span>
      ) : (
        url && <img src={url} alt={alt} className="w-full h-full object-contain" />
      )}
    </span>
  )
}
